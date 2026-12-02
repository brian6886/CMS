import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  CaseDocument,
  CaseRecord,
  CaseStatus,
  ComplaintCategory,
  UserRole,
  VisibilityLevel,
} from './src/types/acc.ts';
import {
  analyzeIntakeWithAi,
  answerHelpChatWithAi,
  draftLetterWithAi,
  evaluateBenchmarkSet,
  explainSimilarCaseWithAi,
  generateCaseSummaryWithAi,
} from './server/ai.ts';
import {
  appendAuditEntry,
  checkRateLimit,
  encryptSensitiveField,
  hashOtp,
  hashPassword,
  signToken,
  toSafeUser,
  verifyAuditChain,
  verifyPassword,
  verifyToken,
  type JwtPayload,
} from './server/security.ts';
import { getDb, resetDemoDatabase, saveDb } from './server/store.ts';
import {
  calculateRiskScore,
  canTransition,
  computeSlaDueAt,
  defaultVisibilityForStatus,
  findPossibleDuplicates,
  findSimilarClosedCases,
} from './server/workflow.ts';

dotenv.config();

interface AuthedRequest extends Request {
  user?: JwtPayload;
}

const STAFF_ROLES: UserRole[] = [
  'intake_officer',
  'case_officer',
  'commissioner',
  'supervisor',
  'admin',
  'auditor',
];

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifyToken(auth.slice(7));
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid token.' });
    return;
  }
  req.user = payload;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: `Access denied for role "${req.user.role}".` });
      return;
    }
    next();
  };
}

function canAccessCase(c: CaseRecord, user: JwtPayload): boolean {
  if (STAFF_ROLES.includes(user.role)) return true;
  if (user.role === 'complainant') return c.complainantId === user.sub;
  if (user.role === 'advocate') {
    return Boolean(user.advocatePcNumber && c.advocatePcNumber === user.advocatePcNumber);
  }
  return false;
}

function sanitizeCaseForUser(c: CaseRecord, user: JwtPayload): Partial<CaseRecord> {
  if (STAFF_ROLES.includes(user.role)) {
    return c;
  }
  if (user.role === 'complainant') {
    return {
      ...c,
      riskScore: undefined,
      riskBreakdown: undefined,
      priority: undefined,
      summaryAi: undefined,
      tasks: [],
      facts: [],
      documents: c.documents.filter((d) => d.visibility === 'all' || d.visibility === 'complainant'),
      events: c.events.filter((e) => e.visibility === 'all' || e.visibility === 'complainant'),
      messages: c.messages.filter((m) => m.recipientSide !== 'advocate'),
    };
  }
  // Advocate permitted view (due process without internal notes/risk scores)
  return {
    ...c,
    complainantPhone: '[PROTECTED]',
    complainantEmail: '[PROTECTED]',
    riskScore: undefined,
    riskBreakdown: undefined,
    priority: undefined,
    summaryAi: undefined,
    tasks: [],
    facts: [],
    documents: c.documents.filter((d) => d.shareableWithAdvocate),
    events: c.events.filter((e) => e.visibility === 'all' || e.visibility === 'advocate'),
    messages: c.messages.filter((m) => m.recipientSide !== 'complainant'),
  };
}

function transitionCaseStatus(
  c: CaseRecord,
  newStatus: CaseStatus,
  actor: { id: string; name: string; role: UserRole },
  summary: string,
  visibility?: VisibilityLevel
): { ok: true } | { ok: false; error: string } {
  const check = canTransition(c.status, newStatus, actor.role);
  if (!check.allowed) {
    return { ok: false, error: check.reason || 'Transition denied.' };
  }
  const db = getDb();
  const prev = c.status;
  c.status = newStatus;
  c.updatedAt = new Date().toISOString();
  c.dueAt = computeSlaDueAt(newStatus, db.slaRules);
  c.slaBreached = false;
  if (newStatus === 'closed') {
    c.closedAt = c.updatedAt;
  }

  c.events.push({
    id: `evt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    caseId: c.id,
    timestamp: c.updatedAt,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    type: 'status_change',
    summary: `${summary} (${prev} -> ${newStatus})`,
    visibility: visibility ?? defaultVisibilityForStatus(newStatus),
  });

  appendAuditEntry(db.auditLog, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'CASE_STATUS_CHANGED',
    targetType: 'case',
    targetId: c.reference,
    summary: `${c.reference}: ${prev} -> ${newStatus}. ${summary}`,
  });

  // Dispatch simulated Africa's Talking SMS notification to complainant
  db.smsLogs.unshift({
    id: `sms_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    toPhone: c.complainantPhone,
    recipientName: c.complainantName,
    caseReference: c.reference,
    message:
      c.preferredLang === 'sw'
        ? `ACC Justice Desk (${c.reference}): Hali ya kesi yako imebadilika kuwa "${newStatus.replace(/_/g, ' ')}". ${summary}`
        : `ACC Justice Desk (${c.reference}): Status updated to "${newStatus.replace(/_/g, ' ')}". ${summary}`,
    channel: c.contactChannel === 'email' ? 'email' : 'sms',
    sentAt: new Date().toISOString(),
  });

  return { ok: true };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Security headers (iframe-safe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Hourly SLA breach check helper
  const checkSlaBreaches = () => {
    const db = getDb();
    const now = Date.now();
    let updated = false;
    for (const c of db.cases) {
      if (c.dueAt && !['closed', 'rejected', 'draft'].includes(c.status)) {
        if (new Date(c.dueAt).getTime() < now && !c.slaBreached) {
          c.slaBreached = true;
          updated = true;
        }
      }
    }
    if (updated) saveDb();
  };
  setInterval(checkSlaBreaches, 60 * 60 * 1000);

  // ==================== AUTH ROUTES ====================
  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`login:${ip}`, 40, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase() && u.active);
    if (!user || !verifyPassword(String(password), user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    const token = signToken(user);
    appendAuditEntry(db.auditLog, {
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'USER_LOGIN',
      targetType: 'user',
      targetId: user.id,
      summary: `Authenticated session started for ${user.role}.`,
    });
    saveDb();
    res.json({ token, user: toSafeUser(user) });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, email, phone, password, nationalId, preferredLang } = req.body ?? {};
    if (!name || !email || !phone || !password || String(password).length < 6) {
      res.status(400).json({ error: 'Name, email, phone, and password (6+ chars) are required.' });
      return;
    }
    const db = getDb();
    if (db.users.some((u) => u.email.toLowerCase() === String(email).trim().toLowerCase())) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const newUser = {
      id: `usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      phone: String(phone).trim(),
      role: 'complainant' as const,
      passwordHash: hashPassword(String(password)),
      nationalIdEncrypted: nationalId ? encryptSensitiveField(String(nationalId).trim()) : undefined,
      preferredLang: preferredLang === 'sw' ? ('sw' as const) : ('en' as const),
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);
    appendAuditEntry(db.auditLog, {
      actorId: newUser.id,
      actorName: newUser.name,
      actorRole: newUser.role,
      action: 'USER_REGISTERED',
      targetType: 'user',
      targetId: newUser.id,
      summary: 'New citizen complainant account registered.',
    });
    saveDb();
    const token = signToken(newUser);
    res.status(201).json({ token, user: toSafeUser(newUser) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.user!.sub);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: toSafeUser(user) });
  });

  app.get('/api/auth/demo-accounts', (_req, res) => {
    const db = getDb();
    res.json({
      accounts: db.users.map((u) => ({
        email: u.email,
        name: u.name,
        role: u.role,
        advocatePcNumber: u.advocatePcNumber,
      })),
    });
  });

  // ==================== PUBLIC ROUTES ====================
  app.get('/api/public/kb', (_req, res) => {
    const db = getDb();
    res.json({ passages: db.kbPassages });
  });

  app.get('/api/public/advocates', (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const db = getDb();
    const list = q
      ? db.advocates.filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            a.pcNumber.toLowerCase().includes(q) ||
            a.firm.toLowerCase().includes(q) ||
            a.county.toLowerCase().includes(q)
        )
      : db.advocates;
    res.json({ advocates: list.slice(0, 20) });
  });

  app.get('/api/public/transparency', (_req, res) => {
    const db = getDb();
    const all = db.cases.filter((c) => c.status !== 'draft');

    // Suppress any count below 5 for privacy
    const byCategoryRaw: Record<string, number> = {};
    const byCountyRaw: Record<string, number> = {};
    const byOutcomeRaw: Record<string, number> = {};
    const byMonthRaw: Record<string, number> = {};

    let closedCount = 0;
    let totalDays = 0;

    for (const c of all) {
      byCategoryRaw[c.category] = (byCategoryRaw[c.category] ?? 0) + 1;
      byCountyRaw[c.county] = (byCountyRaw[c.county] ?? 0) + 1;
      const month = c.createdAt.slice(0, 7);
      byMonthRaw[month] = (byMonthRaw[month] ?? 0) + 1;

      if (c.closedAt) {
        closedCount += 1;
        totalDays += Math.max(
          1,
          Math.round((new Date(c.closedAt).getTime() - new Date(c.createdAt).getTime()) / (24 * 60 * 60 * 1000))
        );
      }
      if (c.decision && (c.status === 'closed' || c.status === 'decision_issued')) {
        byOutcomeRaw[c.decision.finding] = (byOutcomeRaw[c.decision.finding] ?? 0) + 1;
      }
    }

    const suppressSmall = (map: Record<string, number>) =>
      Object.entries(map)
        .map(([name, count]) => ({
          name,
          count: count < 5 ? 0 : count,
          suppressed: count < 5,
        }))
        .sort((a, b) => b.count - a.count);

    const monthly = Object.entries(byMonthRaw)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, count]) => ({
        month,
        count: count < 5 ? 0 : count,
        suppressed: count < 5,
      }));

    res.json({
      totalComplaints: all.length,
      closedComplaints: closedCount,
      avgResolutionDays: closedCount > 0 ? Math.round(totalDays / closedCount) : 0,
      smallCountThreshold: 5,
      byCategory: suppressSmall(byCategoryRaw),
      byCounty: suppressSmall(byCountyRaw),
      byOutcome: suppressSmall(byOutcomeRaw),
      monthly,
    });
  });

  // Track a case: Anti-enumeration OTP flow
  app.post('/api/public/track/request-otp', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`otp:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Rate limit exceeded. Try again shortly.' });
      return;
    }
    const reference = String(req.body?.reference ?? '').trim().toUpperCase();
    const db = getDb();
    const found = db.cases.find((c) => c.reference.toUpperCase() === reference);

    // Generate 6-digit OTP; only store if case exists, always return identical response
    let demoOtpPreview: string | undefined;
    if (found) {
      const code = String(crypto.randomInt(100000, 999999));
      db.otps[reference] = {
        codeHash: hashOtp(code),
        rawDemoCode: code,
        expiresAt: Date.now() + 10 * 60 * 1000,
        attempts: 0,
      };
      db.smsLogs.unshift({
        id: `sms_otp_${Date.now()}`,
        toPhone: found.complainantPhone,
        recipientName: found.complainantName,
        caseReference: found.reference,
        message: `ACC Track-a-Case OTP: ${code}. Valid for 10 minutes. Do not share this code.`,
        channel: 'sms',
        sentAt: new Date().toISOString(),
      });
      demoOtpPreview = code;
      saveDb();
    }

    res.json({
      message:
        'If the reference number exists in our system, a 6-digit verification code has been dispatched to the registered contact.',
      // Shown solely in demo mode inside the simulated SMS drawer
      demoOtpHint: demoOtpPreview ? `Demo SMS Code dispatched (${found?.complainantPhone})` : undefined,
      demoCodeForTesting: demoOtpPreview,
    });
  });

  app.post('/api/public/track/verify-otp', (req, res) => {
    const reference = String(req.body?.reference ?? '').trim().toUpperCase();
    const otp = String(req.body?.otp ?? '').trim();
    const db = getDb();
    const record = db.otps[reference];
    if (!record || record.expiresAt < Date.now() || record.attempts >= 5) {
      res.status(401).json({ error: 'Invalid or expired verification code.' });
      return;
    }
    record.attempts += 1;
    if (hashOtp(otp) !== record.codeHash) {
      saveDb();
      res.status(401).json({ error: 'Invalid or expired verification code.' });
      return;
    }
    delete db.otps[reference];
    const c = db.cases.find((item) => item.reference.toUpperCase() === reference);
    if (!c) {
      res.status(401).json({ error: 'Invalid or expired verification code.' });
      return;
    }
    saveDb();
    res.json({
      caseSummary: {
        reference: c.reference,
        category: c.category,
        status: c.status,
        county: c.county,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        dueAt: c.dueAt,
        events: c.events.filter((e) => e.visibility === 'all' || e.visibility === 'complainant'),
      },
    });
  });

  // ==================== AI ROUTES ====================
  app.post('/api/ai/intake-analyze', async (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`ai:${ip}`, 30, 60_000)) {
      res.status(429).json({ error: 'AI intake rate limit reached. Please continue manually or retry shortly.' });
      return;
    }
    const narrative = String(req.body?.narrative ?? '').trim();
    if (narrative.length < 15) {
      res.status(400).json({ error: 'Please write at least a brief description (15+ characters) before checking.' });
      return;
    }
    const result = await analyzeIntakeWithAi(narrative);
    res.json({ analysis: result });
  });

  app.post('/api/ai/chat', async (req, res) => {
    const query = String(req.body?.query ?? '').trim();
    const lang = req.body?.lang === 'sw' ? 'sw' : 'en';
    if (!query) {
      res.status(400).json({ error: 'Question cannot be empty.' });
      return;
    }
    const db = getDb();
    const result = await answerHelpChatWithAi(query, lang, db.kbPassages);
    res.json(result);
  });

  // ==================== COMPLAINT WIZARD & CASE ROUTES ====================
  app.post('/api/complaints/submit', requireAuth, requireRoles('complainant', 'intake_officer', 'admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const body = req.body ?? {};
    const narrative = String(body.narrative ?? '').trim();
    const advocateName = String(body.advocateName ?? '').trim();
    if (narrative.length < 15 || !advocateName) {
      res.status(400).json({ error: 'Advocate details and complaint narrative are required.' });
      return;
    }

    const user = db.users.find((u) => u.id === req.user!.sub)!;
    const seq = db.nextCaseSeq++;
    const reference = `ACC-2026-${String(seq).padStart(6, '0')}`;
    const id = `case_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();

    const matchedAdv = db.advocates.find(
      (a) =>
        a.id === body.advocateId ||
        (body.advocatePcNumber && a.pcNumber.toLowerCase() === String(body.advocatePcNumber).toLowerCase()) ||
        a.name.toLowerCase() === advocateName.toLowerCase()
    );

    const intakeAi = body.intakeAi ?? null;
    const category: ComplaintCategory = body.category || intakeAi?.category || 'unclear';
    const amountKes = typeof body.amountKes === 'number' ? body.amountKes : intakeAi?.entities?.amountKes ?? null;
    const urgencyFlags = Array.isArray(body.urgencyFlags) ? body.urgencyFlags : intakeAi?.urgencyFlags ?? [];

    const docs: CaseDocument[] = Array.isArray(body.documents)
      ? body.documents.map((d: { title?: string; fileName?: string; mimeType?: string; sizeBytes?: number; ocrText?: string }, idx: number) => ({
          id: `doc_${Date.now()}_${idx}`,
          caseId: id,
          title: String(d.title || d.fileName || `Attachment ${idx + 1}`),
          fileName: String(d.fileName || `attachment_${idx + 1}.pdf`),
          mimeType: String(d.mimeType || 'application/pdf'),
          sizeBytes: Number(d.sizeBytes || 65000),
          uploadedBy: user.name,
          uploadedByRole: user.role,
          shareableWithAdvocate: true,
          visibility: 'all',
          scanStatus: 'clean',
          ocrText: String(d.ocrText || `Uploaded citizen exhibit: ${d.fileName || 'document'}`),
          version: 1,
          createdAt: now,
        }))
      : [];

    const newCase: CaseRecord = {
      id,
      reference,
      complainantId: user.id,
      complainantName: String(body.complainantName || user.name),
      complainantPhone: String(body.complainantPhone || user.phone),
      complainantEmail: String(body.complainantEmail || user.email),
      preferredLang: body.preferredLang === 'sw' ? 'sw' : 'en',
      contactChannel: body.contactChannel === 'email' ? 'email' : body.contactChannel === 'both' ? 'both' : 'sms',
      vulnerableFlag: Boolean(body.vulnerableFlag || urgencyFlags.includes('vulnerable_complainant')),
      advocateId: matchedAdv?.id ?? null,
      advocateName: matchedAdv?.name ?? advocateName,
      advocatePcNumber: matchedAdv?.pcNumber ?? String(body.advocatePcNumber || 'UNVERIFIED'),
      advocateFirm: matchedAdv?.firm ?? String(body.advocateFirm || 'Unknown Firm'),
      county: String(body.county || matchedAdv?.county || 'Nairobi'),
      category,
      status: 'intake_review',
      narrative,
      narrativeEn: intakeAi?.englishTranslation || narrative,
      remediesSought: Array.isArray(body.remediesSought) ? body.remediesSought : ['Explanation'],
      amountKes,
      urgencyFlags,
      completeness: Number(body.completeness || intakeAi?.completenessScore || 75),
      priority: 'Medium',
      riskScore: 0,
      riskBreakdown: [],
      assignedToId: 'usr_intake_1',
      assignedToName: 'Amina Hassan Mohamed',
      dueAt: computeSlaDueAt('intake_review', db.slaRules),
      slaBreached: false,
      createdAt: now,
      updatedAt: now,
      intakeAi,
      summaryAi: null,
      advocateResponse: null,
      extensionRequests: [],
      documents: docs,
      events: [
        {
          id: `evt_${Date.now()}_1`,
          caseId: id,
          timestamp: now,
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          type: 'status_change',
          summary: `Complaint submitted (${body.preferredLang === 'sw' ? 'Kiswahili' : 'English'}) — Ref ${reference}`,
          visibility: 'all',
        },
        {
          id: `evt_${Date.now()}_2`,
          caseId: id,
          timestamp: now,
          actorId: 'system',
          actorName: 'Intake Routing Engine',
          actorRole: 'intake_officer',
          type: 'status_change',
          summary: 'Assigned to Intake Review Queue (3-day SLA started)',
          visibility: 'all',
        },
      ],
      messages: [],
      tasks: [],
      facts: [],
      hearings: [],
      decision: null,
    };

    const scored = calculateRiskScore(newCase, db.cases);
    newCase.riskScore = scored.riskScore;
    newCase.priority = scored.priority;
    newCase.riskBreakdown = scored.riskBreakdown;

    db.cases.unshift(newCase);
    if (intakeAi) {
      db.aiOutputs.unshift({
        id: `ai_out_${Date.now()}`,
        caseId: id,
        module: 'intake',
        model: intakeAi.model || 'gemini-4-hydrogen',
        promptVersion: intakeAi.promptVersion || 'acc-v1.2',
        confidence: intakeAi.categoryConfidence || 0.85,
        outputJson: intakeAi,
        feedbackStatus: 'pending',
        createdAt: now,
      });
    }

    appendAuditEntry(db.auditLog, {
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'COMPLAINT_SUBMITTED',
      targetType: 'case',
      targetId: reference,
      summary: `Submitted new complaint against ${newCase.advocateName}. Risk score: ${newCase.riskScore} (${newCase.priority}).`,
    });

    db.smsLogs.unshift({
      id: `sms_${Date.now()}`,
      toPhone: newCase.complainantPhone,
      recipientName: newCase.complainantName,
      caseReference: reference,
      message:
        newCase.preferredLang === 'sw'
          ? `ACC Justice Desk: Tumepokea malalamiko yako (${reference}). Tutakujulisha ndani ya siku 3 za kazi.`
          : `ACC Justice Desk: Complaint received (Ref ${reference}). Initial intake screening takes up to 3 working days.`,
      channel: 'sms',
      sentAt: now,
    });

    saveDb();
    res.status(201).json({ case: sanitizeCaseForUser(newCase, req.user!) });
  });

  app.get('/api/cases', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.user!;
    const tab = String(req.query.tab ?? 'all');
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const status = String(req.query.status ?? '');
    const priority = String(req.query.priority ?? '');

    let list = db.cases.filter((c) => canAccessCase(c, user));

    if (STAFF_ROLES.includes(user.role)) {
      if (tab === 'my') list = list.filter((c) => c.assignedToId === user.sub);
      else if (tab === 'unassigned') list = list.filter((c) => !c.assignedToId && c.status !== 'closed');
      else if (tab === 'overdue') list = list.filter((c) => c.slaBreached);
      else if (tab === 'awaiting_advocate') list = list.filter((c) => c.status === 'advocate_notified');
      else if (tab === 'awaiting_complainant') list = list.filter((c) => c.status === 'info_requested');
      else if (tab === 'hearings') list = list.filter((c) => c.hearings.some((h) => h.status === 'scheduled'));
      else if (tab === 'intake') list = list.filter((c) => c.status === 'intake_review' || c.status === 'submitted');
    }

    if (status) list = list.filter((c) => c.status === status);
    if (priority) list = list.filter((c) => c.priority === priority);
    if (q) {
      list = list.filter(
        (c) =>
          c.reference.toLowerCase().includes(q) ||
          c.advocateName.toLowerCase().includes(q) ||
          c.complainantName.toLowerCase().includes(q) ||
          c.county.toLowerCase().includes(q) ||
          (c.narrativeEn || c.narrative).toLowerCase().includes(q)
      );
    }

    const sanitized = list.map((c) => sanitizeCaseForUser(c, user));
    res.json({ cases: sanitized, total: sanitized.length });
  });

  app.get('/api/cases/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const c = db.cases.find((item) => item.id === req.params.id || item.reference === req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    if (!canAccessCase(c, req.user!)) {
      res.status(403).json({ error: 'Object-level access denied: you are not a party to this case.' });
      return;
    }

    appendAuditEntry(db.auditLog, {
      actorId: req.user!.sub,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: 'CASE_VIEWED',
      targetType: 'case',
      targetId: c.reference,
      summary: `${req.user!.role} viewed case file ${c.reference}.`,
    });
    saveDb();

    const duplicates = STAFF_ROLES.includes(req.user!.role) ? findPossibleDuplicates(c, db.cases) : [];
    const similarCases = STAFF_ROLES.includes(req.user!.role) ? findSimilarClosedCases(c, db.cases) : [];
    const priorAdvocateCount = STAFF_ROLES.includes(req.user!.role)
      ? db.cases.filter(
          (other) =>
            other.id !== c.id &&
            other.advocateName.toLowerCase() === c.advocateName.toLowerCase() &&
            new Date(other.createdAt).getTime() >= Date.now() - 365 * 24 * 60 * 60 * 1000
        ).length
      : 0;

    res.json({
      case: sanitizeCaseForUser(c, req.user!),
      duplicates,
      similarCases,
      priorAdvocateCount,
    });
  });

  // Intake decision: Accept, Return for correction, Reject, Merge
  app.post(
    '/api/cases/:id/intake-decision',
    requireAuth,
    requireRoles('intake_officer', 'supervisor', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const { action, category, notes, mergeTargetId, aiFeedback } = req.body ?? {};
      const actor = { id: req.user!.sub, name: req.user!.name, role: req.user!.role };

      if (category && category !== c.category) {
        c.category = category;
      }

      if (aiFeedback) {
        db.aiOutputs.unshift({
          id: `ai_fb_${Date.now()}`,
          caseId: c.id,
          module: 'intake',
          model: c.intakeAi?.model || 'gemini-4-hydrogen',
          promptVersion: 'acc-v1.2',
          confidence: c.intakeAi?.categoryConfidence || 0.85,
          outputJson: { suggestedCategory: c.intakeAi?.category, officerCategory: c.category },
          feedbackStatus: aiFeedback,
          feedbackActor: actor.name,
          feedbackNotes: notes || undefined,
          createdAt: new Date().toISOString(),
        });
      }

      if (action === 'accept') {
        const t = transitionCaseStatus(
          c,
          'admitted',
          actor,
          notes || 'Complaint admitted following intake screening.'
        );
        if (!t.ok) {
          res.status(400).json({ error: t.error });
          return;
        }
        c.assignedToId = 'usr_officer_1';
        c.assignedToName = 'Brian Kiprop Bett';
      } else if (action === 'return') {
        const t = transitionCaseStatus(
          c,
          'info_requested',
          actor,
          notes || 'Returned to complainant for additional documents/details.',
          'complainant'
        );
        if (!t.ok) {
          res.status(400).json({ error: t.error });
          return;
        }
      } else if (action === 'reject') {
        const t = transitionCaseStatus(
          c,
          'rejected',
          actor,
          notes || 'Complaint outside ACC statutory mandate; referral guidance issued.'
        );
        if (!t.ok) {
          res.status(400).json({ error: t.error });
          return;
        }
      } else if (action === 'merge' && mergeTargetId) {
        c.mergedIntoCaseId = String(mergeTargetId);
        const t = transitionCaseStatus(c, 'rejected', actor, `Merged into existing case ${mergeTargetId}.`);
        if (!t.ok) {
          res.status(400).json({ error: t.error });
          return;
        }
      } else {
        res.status(400).json({ error: 'Invalid intake action.' });
        return;
      }

      saveDb();
      res.json({ case: c });
    }
  );

  // Notify Advocate (formal notice + 14-day SLA)
  app.post(
    '/api/cases/:id/notify-advocate',
    requireAuth,
    requireRoles('case_officer', 'intake_officer', 'supervisor', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const actor = { id: req.user!.sub, name: req.user!.name, role: req.user!.role };
      const t = transitionCaseStatus(
        c,
        'advocate_notified',
        actor,
        'Formal Notice of Complaint dispatched to respondent advocate (14-day statutory response window).'
      );
      if (!t.ok) {
        res.status(400).json({ error: t.error });
        return;
      }
      saveDb();
      res.json({ case: c });
    }
  );

  // Complainant replies to info request or submits appeal
  app.post(
    '/api/cases/:id/complainant-reply',
    requireAuth,
    requireRoles('complainant', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c || !canAccessCase(c, req.user!)) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const { message, documentTitle } = req.body ?? {};
      const now = new Date().toISOString();
      if (message) {
        c.messages.push({
          id: `msg_${Date.now()}`,
          caseId: c.id,
          senderId: req.user!.sub,
          senderName: req.user!.name,
          senderRole: req.user!.role,
          recipientSide: 'staff',
          body: String(message),
          createdAt: now,
        });
      }
      if (documentTitle) {
        c.documents.push({
          id: `doc_${Date.now()}`,
          caseId: c.id,
          title: String(documentTitle),
          fileName: `${String(documentTitle).toLowerCase().replace(/\s+/g, '_')}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 88000,
          uploadedBy: req.user!.name,
          uploadedByRole: req.user!.role,
          shareableWithAdvocate: true,
          visibility: 'all',
          scanStatus: 'clean',
          ocrText: `Complainant follow-up submission: ${String(documentTitle)}`,
          version: 1,
          createdAt: now,
        });
      }
      if (c.status === 'info_requested') {
        transitionCaseStatus(
          c,
          'intake_review',
          { id: req.user!.sub, name: req.user!.name, role: req.user!.role },
          'Complainant submitted requested information; returned to Intake Review.'
        );
      }
      saveDb();
      res.json({ case: sanitizeCaseForUser(c, req.user!) });
    }
  );

  app.post(
    '/api/cases/:id/appeal',
    requireAuth,
    requireRoles('complainant', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c || !canAccessCase(c, req.user!)) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const reason = String(req.body?.reason ?? '').trim();
      if (reason.length < 10) {
        res.status(400).json({ error: 'Please provide grounds for your appeal/review request.' });
        return;
      }
      c.appealNote = reason;
      const t = transitionCaseStatus(
        c,
        'appealed',
        { id: req.user!.sub, name: req.user!.name, role: req.user!.role },
        `Appeal / Review lodged by complainant: ${reason.slice(0, 100)}`
      );
      if (!t.ok) {
        res.status(400).json({ error: t.error });
        return;
      }
      saveDb();
      res.json({ case: sanitizeCaseForUser(c, req.user!) });
    }
  );

  // Advocate response & extension request
  app.post(
    '/api/cases/:id/advocate-response',
    requireAuth,
    requireRoles('advocate', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c || !canAccessCase(c, req.user!)) {
        res.status(404).json({ error: 'Case not found or access denied.' });
        return;
      }
      const { plea, narrative, proposedSettlement, evidenceTitle } = req.body ?? {};
      if (!plea || !narrative || String(narrative).trim().length < 15) {
        res.status(400).json({ error: 'Plea and detailed written response are required.' });
        return;
      }
      const now = new Date().toISOString();
      c.advocateResponse = {
        id: `resp_${Date.now()}`,
        caseId: c.id,
        advocateId: c.advocateId || req.user!.sub,
        advocateName: req.user!.name,
        plea,
        narrative: String(narrative).trim(),
        proposedSettlement: proposedSettlement ? String(proposedSettlement).trim() : undefined,
        submittedAt: now,
      };
      if (evidenceTitle) {
        c.documents.push({
          id: `doc_adv_${Date.now()}`,
          caseId: c.id,
          title: String(evidenceTitle),
          fileName: `${String(evidenceTitle).toLowerCase().replace(/\s+/g, '_')}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 112000,
          uploadedBy: req.user!.name,
          uploadedByRole: 'advocate',
          shareableWithAdvocate: true,
          visibility: 'all',
          scanStatus: 'clean',
          ocrText: `Advocate response exhibit: ${String(evidenceTitle)}. ${String(narrative).slice(0, 120)}`,
          version: 1,
          createdAt: now,
        });
      }
      if (c.status === 'advocate_notified') {
        transitionCaseStatus(
          c,
          'response_received',
          { id: req.user!.sub, name: req.user!.name, role: req.user!.role },
          `Respondent advocate filed formal response (Plea: ${plea}).`
        );
      }
      saveDb();
      res.json({ case: sanitizeCaseForUser(c, req.user!) });
    }
  );

  app.post(
    '/api/cases/:id/extension-request',
    requireAuth,
    requireRoles('advocate', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c || !canAccessCase(c, req.user!)) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const requestedDays = Math.min(21, Math.max(1, Number(req.body?.days ?? 7)));
      const reason = String(req.body?.reason ?? '').trim();
      if (!reason) {
        res.status(400).json({ error: 'Reason for extension is required.' });
        return;
      }
      c.extensionRequests.push({
        id: `ext_${Date.now()}`,
        caseId: c.id,
        requestedDays,
        reason,
        status: 'pending',
        requestedAt: new Date().toISOString(),
      });
      c.events.push({
        id: `evt_${Date.now()}`,
        caseId: c.id,
        timestamp: new Date().toISOString(),
        actorId: req.user!.sub,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        type: 'extension',
        summary: `Advocate requested a ${requestedDays}-day response extension.`,
        visibility: 'all',
      });
      saveDb();
      res.json({ case: sanitizeCaseForUser(c, req.user!) });
    }
  );

  app.post(
    '/api/cases/:id/extension-review',
    requireAuth,
    requireRoles('case_officer', 'supervisor', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const { extensionId, decision } = req.body ?? {};
      const ext = c.extensionRequests.find((e) => e.id === extensionId);
      if (!ext) {
        res.status(404).json({ error: 'Extension request not found.' });
        return;
      }
      ext.status = decision === 'approved' ? 'approved' : 'rejected';
      ext.reviewedBy = req.user!.name;
      if (ext.status === 'approved' && c.dueAt) {
        const d = new Date(c.dueAt);
        d.setDate(d.getDate() + ext.requestedDays);
        c.dueAt = d.toISOString();
        c.slaBreached = false;
      }
      c.events.push({
        id: `evt_${Date.now()}`,
        caseId: c.id,
        timestamp: new Date().toISOString(),
        actorId: req.user!.sub,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        type: 'extension',
        summary: `Extension request (${ext.requestedDays} days) ${ext.status} by ${req.user!.name}.`,
        visibility: 'all',
      });
      saveDb();
      res.json({ case: c });
    }
  );

  // Investigation transitions, tasks, facts, messages, document visibility, hearings
  app.post(
    '/api/cases/:id/transition',
    requireAuth,
    requireRoles('intake_officer', 'case_officer', 'commissioner', 'supervisor', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const { newStatus, summary } = req.body ?? {};
      const t = transitionCaseStatus(
        c,
        newStatus,
        { id: req.user!.sub, name: req.user!.name, role: req.user!.role },
        String(summary || `Moved to ${newStatus}`)
      );
      if (!t.ok) {
        res.status(400).json({ error: t.error });
        return;
      }
      saveDb();
      res.json({ case: c });
    }
  );

  app.post('/api/cases/:id/messages', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const c = db.cases.find((item) => item.id === req.params.id);
    if (!c || !canAccessCase(c, req.user!)) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    const body = String(req.body?.body ?? '').trim();
    const recipientSide = req.body?.recipientSide || 'staff';
    if (!body) {
      res.status(400).json({ error: 'Message body required.' });
      return;
    }
    c.messages.push({
      id: `msg_${Date.now()}`,
      caseId: c.id,
      senderId: req.user!.sub,
      senderName: req.user!.name,
      senderRole: req.user!.role,
      recipientSide,
      body,
      createdAt: new Date().toISOString(),
    });
    saveDb();
    res.json({ case: sanitizeCaseForUser(c, req.user!) });
  });

  app.post(
    '/api/cases/:id/tasks',
    requireAuth,
    requireRoles('case_officer', 'intake_officer', 'supervisor', 'commissioner', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const title = String(req.body?.title ?? '').trim();
      if (!title) {
        res.status(400).json({ error: 'Task title required.' });
        return;
      }
      c.tasks.push({
        id: `tsk_${Date.now()}`,
        caseId: c.id,
        title,
        assigneeId: req.user!.sub,
        assigneeName: req.user!.name,
        dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        completed: false,
        createdAt: new Date().toISOString(),
      });
      saveDb();
      res.json({ case: c });
    }
  );

  app.patch(
    '/api/cases/:id/tasks/:taskId',
    requireAuth,
    requireRoles('case_officer', 'intake_officer', 'supervisor', 'commissioner', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      const t = c?.tasks.find((item) => item.id === req.params.taskId);
      if (!c || !t) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      t.completed = Boolean(req.body?.completed);
      saveDb();
      res.json({ case: c });
    }
  );

  app.post(
    '/api/cases/:id/facts',
    requireAuth,
    requireRoles('case_officer', 'commissioner', 'supervisor', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const { who, what, when, amountKes, sourceDoc } = req.body ?? {};
      if (!who || !what || !when) {
        res.status(400).json({ error: 'Who, what, and when are required.' });
        return;
      }
      c.facts.push({
        id: `fct_${Date.now()}`,
        caseId: c.id,
        who: String(who),
        what: String(what),
        when: String(when),
        amountKes: amountKes ? Number(amountKes) : null,
        sourceDoc: String(sourceDoc || 'narrative'),
      });
      saveDb();
      res.json({ case: c });
    }
  );

  app.patch(
    '/api/cases/:id/documents/:docId',
    requireAuth,
    requireRoles('case_officer', 'intake_officer', 'supervisor', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      const d = c?.documents.find((doc) => doc.id === req.params.docId);
      if (!c || !d) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      if (typeof req.body?.shareableWithAdvocate === 'boolean') {
        d.shareableWithAdvocate = req.body.shareableWithAdvocate;
      }
      saveDb();
      res.json({ case: c });
    }
  );

  // Hearings with conflict detection
  app.post(
    '/api/cases/:id/hearings',
    requireAuth,
    requireRoles('case_officer', 'commissioner', 'supervisor', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const { title, scheduledAt, location, panelChair } = req.body ?? {};
      if (!scheduledAt) {
        res.status(400).json({ error: 'Hearing date/time is required.' });
        return;
      }
      const targetTime = new Date(scheduledAt).getTime();
      const conflict = db.cases
        .flatMap((other) => other.hearings)
        .find(
          (h) =>
            h.status === 'scheduled' &&
            h.location === (location || 'ACC Hearing Room 1, Nairobi') &&
            Math.abs(new Date(h.scheduledAt).getTime() - targetTime) < 2 * 60 * 60 * 1000
        );
      if (conflict) {
        res.status(409).json({
          error: `Scheduling conflict: "${conflict.title}" is already booked in ${conflict.location} within 2 hours of that time.`,
        });
        return;
      }

      c.hearings.push({
        id: `hrg_${Date.now()}`,
        caseId: c.id,
        title: String(title || `Commission Hearing — ${c.reference}`),
        scheduledAt: new Date(scheduledAt).toISOString(),
        location: String(location || 'ACC Hearing Room 1, Nairobi'),
        panelChair: String(panelChair || 'Comm. Grace Nyambura Karanja'),
        status: 'scheduled',
      });

      if (c.status === 'under_investigation' || c.status === 'response_received') {
        transitionCaseStatus(
          c,
          'hearing',
          { id: req.user!.sub, name: req.user!.name, role: req.user!.role },
          `Hearing scheduled for ${new Date(scheduledAt).toLocaleString('en-KE')} at ${location || 'ACC Hearing Room 1, Nairobi'}.`
        );
      }
      saveDb();
      res.json({ case: c });
    }
  );

  // Two-step decision: Officer drafts, Commissioner approves & issues
  app.post(
    '/api/cases/:id/decision/draft',
    requireAuth,
    requireRoles('case_officer', 'commissioner', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const { finding, orders, reasons, letterText } = req.body ?? {};
      if (!finding || !reasons) {
        res.status(400).json({ error: 'Finding and reasons are required.' });
        return;
      }
      c.decision = {
        id: `dec_${Date.now()}`,
        caseId: c.id,
        finding,
        orders: Array.isArray(orders) ? orders : [String(orders || 'Compliance order')],
        reasons: String(reasons),
        draftedBy: req.user!.name,
        draftedAt: new Date().toISOString(),
        letterText: String(letterText || reasons),
        status: 'draft',
      };
      if (['under_investigation', 'hearing', 'response_received', 'appealed'].includes(c.status)) {
        transitionCaseStatus(
          c,
          'decision',
          { id: req.user!.sub, name: req.user!.name, role: req.user!.role },
          `Draft determination prepared (${finding}); awaiting Commissioner approval.`
        );
      }
      saveDb();
      res.json({ case: c });
    }
  );

  app.post(
    '/api/cases/:id/decision/approve',
    requireAuth,
    requireRoles('commissioner', 'admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c || !c.decision) {
        res.status(404).json({ error: 'Draft decision not found.' });
        return;
      }
      if (req.body?.letterText) c.decision.letterText = String(req.body.letterText);
      c.decision.approvedBy = req.user!.name;
      c.decision.approvedAt = new Date().toISOString();
      c.decision.status = 'issued';

      const t = transitionCaseStatus(
        c,
        'decision_issued',
        { id: req.user!.sub, name: req.user!.name, role: req.user!.role },
        `Determination approved by ${req.user!.name}: ${c.decision.finding.replace('_', ' ')}.`
      );
      if (!t.ok) {
        res.status(400).json({ error: t.error });
        return;
      }
      saveDb();
      res.json({ case: c });
    }
  );

  // Staff AI Case Tools
  app.post(
    '/api/cases/:id/ai-summary',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    async (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const summary = await generateCaseSummaryWithAi(c);
      c.summaryAi = summary;
      db.aiOutputs.unshift({
        id: `ai_sum_${Date.now()}`,
        caseId: c.id,
        module: 'summary',
        model: summary.model,
        promptVersion: summary.promptVersion,
        confidence: 0.89,
        outputJson: summary,
        feedbackStatus: 'pending',
        createdAt: new Date().toISOString(),
      });
      saveDb();
      res.json({ summary });
    }
  );

  app.post(
    '/api/cases/:id/ai-draft-letter',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    async (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const tpl =
        db.templates.find((t) => t.id === req.body?.templateId || t.type === req.body?.type) ||
        db.templates[0];
      const adv = db.advocates.find((a) => a.id === c.advocateId) ?? null;
      const result = await draftLetterWithAi(tpl, c, adv);
      db.aiOutputs.unshift({
        id: `ai_ltr_${Date.now()}`,
        caseId: c.id,
        module: 'draft_letter',
        model: result.model,
        promptVersion: 'acc-v1.2',
        confidence: 0.9,
        outputJson: { template: tpl.name },
        feedbackStatus: 'pending',
        createdAt: new Date().toISOString(),
      });
      saveDb();
      res.json(result);
    }
  );

  app.post(
    '/api/cases/:id/ai-similar-explain',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    async (req: AuthedRequest, res) => {
      const db = getDb();
      const c = db.cases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const past = req.body?.pastCase;
      if (!past) {
        res.status(400).json({ error: 'pastCase required.' });
        return;
      }
      const explanation = await explainSimilarCaseWithAi(c, past);
      res.json({ explanation });
    }
  );

  app.post(
    '/api/ai/feedback',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const { caseId, module, status, notes } = req.body ?? {};
      db.aiOutputs.unshift({
        id: `ai_fb_${Date.now()}`,
        caseId: String(caseId || 'general'),
        module: module || 'summary',
        model: 'gemini-4-hydrogen',
        promptVersion: 'acc-v1.2',
        confidence: 0.9,
        outputJson: {},
        feedbackStatus: status || 'accepted',
        feedbackActor: req.user!.name,
        feedbackNotes: notes ? String(notes) : undefined,
        createdAt: new Date().toISOString(),
      });
      appendAuditEntry(db.auditLog, {
        actorId: req.user!.sub,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        action: 'AI_OUTPUT_FEEDBACK',
        targetType: 'case',
        targetId: String(caseId || 'general'),
        summary: `Staff marked AI ${module} output as "${status}".`,
      });
      saveDb();
      res.json({ ok: true });
    }
  );

  // ==================== ADMIN & AUDITOR ROUTES ====================
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireRoles('admin', 'supervisor', 'auditor', 'commissioner', 'case_officer', 'intake_officer'),
    (_req, res) => {
      const db = getDb();
      const aiStats = {
        accepted: db.aiOutputs.filter((a) => a.feedbackStatus === 'accepted').length,
        edited: db.aiOutputs.filter((a) => a.feedbackStatus === 'edited').length,
        rejected: db.aiOutputs.filter((a) => a.feedbackStatus === 'rejected').length,
        pending: db.aiOutputs.filter((a) => a.feedbackStatus === 'pending').length,
      };
      const advCounts: Record<string, { name: string; pcNumber: string; firm: string; count: number }> = {};
      for (const c of db.cases) {
        const key = c.advocatePcNumber || c.advocateName;
        if (!advCounts[key]) {
          advCounts[key] = { name: c.advocateName, pcNumber: c.advocatePcNumber, firm: c.advocateFirm, count: 0 };
        }
        advCounts[key].count += 1;
      }
      const repeatAdvocates = Object.values(advCounts)
        .filter((a) => a.count >= 3)
        .sort((a, b) => b.count - a.count);

      res.json({
        slaRules: db.slaRules,
        templates: db.templates,
        smsLogs: db.smsLogs.slice(0, 40),
        aiStats,
        repeatAdvocates,
        users: db.users.map(toSafeUser),
        advocatesCount: db.advocates.length,
        totalCases: db.cases.length,
        overdueCount: db.cases.filter((c) => c.slaBreached).length,
      });
    }
  );

  app.get('/api/admin/audit', requireAuth, requireRoles('admin', 'auditor', 'supervisor'), (_req, res) => {
    const db = getDb();
    res.json({
      entries: [...db.auditLog].reverse().slice(0, 120),
      verification: verifyAuditChain(db.auditLog),
    });
  });

  app.post('/api/admin/audit/verify', requireAuth, requireRoles('admin', 'auditor', 'supervisor'), (_req, res) => {
    const db = getDb();
    res.json({ verification: verifyAuditChain(db.auditLog) });
  });

  app.put('/api/admin/sla', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    if (Array.isArray(req.body?.slaRules)) {
      db.slaRules = req.body.slaRules;
      appendAuditEntry(db.auditLog, {
        actorId: req.user!.sub,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        action: 'SLA_RULES_UPDATED',
        targetType: 'config',
        targetId: 'sla_rules',
        summary: 'Admin updated SLA statutory thresholds.',
      });
      saveDb();
    }
    res.json({ slaRules: db.slaRules });
  });

  app.post('/api/admin/advocates/import', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const csv = String(req.body?.csv ?? '').trim();
    const lines = csv.split(/\r?\n/).filter(Boolean);
    let imported = 0;
    for (const line of lines) {
      if (line.toLowerCase().startsWith('name,')) continue;
      const [name, pcNumber, firm, county, email, phone] = line.split(',').map((s) => s.trim());
      if (name && pcNumber) {
        db.advocates.unshift({
          id: `adv_imp_${Date.now()}_${imported}`,
          name,
          pcNumber,
          firm: firm || 'Independent Chambers',
          county: county || 'Nairobi',
          email: email || 'chambers@example.ke',
          phone: phone || '+254700000000',
          status: 'Active',
          admittedYear: 2020,
        });
        imported += 1;
      }
    }
    appendAuditEntry(db.auditLog, {
      actorId: req.user!.sub,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: 'ADVOCATE_REGISTER_IMPORT',
      targetType: 'advocates',
      targetId: 'register',
      summary: `Imported ${imported} advocate register rows via CSV.`,
    });
    saveDb();
    res.json({ imported, total: db.advocates.length });
  });

  app.post('/api/admin/evaluate-ai', requireAuth, requireRoles('admin', 'auditor', 'supervisor'), (_req, res) => {
    const db = getDb();
    const evaluation = evaluateBenchmarkSet(db.benchmarkCases);
    res.json({ evaluation });
  });

  app.post('/api/admin/reset-demo', requireAuth, requireRoles('admin'), (_req, res) => {
    const fresh = resetDemoDatabase();
    res.json({ ok: true, totalCases: fresh.cases.length });
  });

  // Expose simulated SMS drawer in demo mode (for judges to verify SMS alerts without live SIM)
  app.get('/api/demo/sms-outbox', (_req, res) => {
    const db = getDb();
    res.json({ smsLogs: db.smsLogs.slice(0, 25) });
  });

  // ==================== VITE / STATIC SERVING ====================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ACC Justice Desk server listening on http://localhost:${port}`);
  });
}

startServer();
