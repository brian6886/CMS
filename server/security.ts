import crypto from 'node:crypto';
import type { AuditLogEntry, SafeUser, UserRecord, UserRole } from '../src/types/acc.ts';

const JWT_SECRET =
  process.env.ACC_JWT_SECRET && process.env.ACC_JWT_SECRET.trim().length > 0
    ? process.env.ACC_JWT_SECRET
    : crypto.randomBytes(32).toString('hex');

const ENC_KEY = crypto.createHash('sha256').update(JWT_SECRET).digest();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function encryptSensitiveField(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENC_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSensitiveField(cipherText: string): string {
  const [ivHex, tagHex, dataHex] = cipherText.split(':');
  if (!ivHex || !tagHex || !dataHex) return '';
  const decipher = crypto.createDecipheriv('aes-256-gcm', ENC_KEY, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export interface JwtPayload {
  sub: string;
  role: UserRole;
  name: string;
  email: string;
  advocatePcNumber?: string;
  exp: number;
}

export function signToken(user: UserRecord, ttlSeconds = 60 * 60 * 12): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload: JwtPayload = {
    sub: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    advocatePcNumber: user.advocatePcNumber,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as JwtPayload;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function toSafeUser(user: UserRecord): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    advocatePcNumber: user.advocatePcNumber,
    preferredLang: user.preferredLang,
  };
}

export function redactPiiForAi(text: string): string {
  return text
    .replace(/\b(?:\+?254|0)[17]\d{8}\b/g, '[PHONE_REDACTED]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[EMAIL_REDACTED]')
    .replace(/\b\d{7,9}\b/g, (match) => {
      // Keep likely KES amounts near 'KES' or 'Ksh' or 'shilling', redact standalone ID-like 8-digit numbers
      return match.length === 8 ? '[ID_OR_REF]' : match;
    });
}

export function computeAuditHash(
  prevHash: string,
  seq: number,
  timestamp: string,
  actorId: string,
  action: string,
  targetType: string,
  targetId: string,
  summary: string
): string {
  const canonical = `${prevHash}|${seq}|${timestamp}|${actorId}|${action}|${targetType}|${targetId}|${summary}`;
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function appendAuditEntry(
  log: AuditLogEntry[],
  entry: Omit<AuditLogEntry, 'id' | 'seq' | 'prevHash' | 'hash' | 'timestamp'> & { timestamp?: string }
): AuditLogEntry {
  const prev = log[log.length - 1];
  const prevHash = prev ? prev.hash : '0000000000000000000000000000000000000000000000000000000000000000';
  const seq = prev ? prev.seq + 1 : 1;
  const timestamp = entry.timestamp ?? new Date().toISOString();
  const hash = computeAuditHash(
    prevHash,
    seq,
    timestamp,
    entry.actorId,
    entry.action,
    entry.targetType,
    entry.targetId,
    entry.summary
  );
  const fullEntry: AuditLogEntry = {
    id: `aud_${seq}_${crypto.randomBytes(4).toString('hex')}`,
    seq,
    timestamp,
    actorId: entry.actorId,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    summary: entry.summary,
    prevHash,
    hash,
  };
  log.push(fullEntry);
  return fullEntry;
}

export function verifyAuditChain(log: AuditLogEntry[]): {
  valid: boolean;
  totalEntries: number;
  verifiedEntries: number;
  brokenAtSeq: number | null;
  headHash: string | null;
} {
  let expectedPrev = '0000000000000000000000000000000000000000000000000000000000000000';
  for (let i = 0; i < log.length; i++) {
    const item = log[i];
    if (item.prevHash !== expectedPrev) {
      return {
        valid: false,
        totalEntries: log.length,
        verifiedEntries: i,
        brokenAtSeq: item.seq,
        headHash: log[log.length - 1]?.hash ?? null,
      };
    }
    const recomputed = computeAuditHash(
      item.prevHash,
      item.seq,
      item.timestamp,
      item.actorId,
      item.action,
      item.targetType,
      item.targetId,
      item.summary
    );
    if (recomputed !== item.hash) {
      return {
        valid: false,
        totalEntries: log.length,
        verifiedEntries: i,
        brokenAtSeq: item.seq,
        headHash: log[log.length - 1]?.hash ?? null,
      };
    }
    expectedPrev = item.hash;
  }
  return {
    valid: true,
    totalEntries: log.length,
    verifiedEntries: log.length,
    brokenAtSeq: null,
    headHash: log[log.length - 1]?.hash ?? null,
  };
}

export function hashOtp(otp: string): string {
  return crypto.createHmac('sha256', JWT_SECRET).update(otp).digest('hex');
}

// Simple token-bucket rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}
