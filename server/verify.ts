import assert from 'node:assert/strict';
import { deterministicIntakeFallback } from './ai.ts';
import { appendAuditEntry, hashOtp, verifyAuditChain } from './security.ts';
import { createInitialDatabase } from './seedData.ts';
import { calculateRiskScore, canTransition } from './workflow.ts';

console.log('Running ACC Justice Desk verification suite...');

// 1. Seed dataset checks
const db = createInitialDatabase();
assert.equal(db.cases.length, 150, 'Expected 150 synthetic cases');
assert.equal(db.advocates.length, 40, 'Expected 40 synthetic advocates');
assert.equal(db.benchmarkCases.length, 50, 'Expected 50 labelled AI benchmark cases');

// 2. Workflow transition & RBAC checks
assert.equal(canTransition('intake_review', 'admitted', 'intake_officer').allowed, true);
assert.equal(canTransition('intake_review', 'admitted', 'complainant').allowed, false);
assert.equal(canTransition('decision', 'decision_issued', 'case_officer').allowed, false);
assert.equal(canTransition('decision', 'decision_issued', 'commissioner').allowed, true);
assert.equal(canTransition('closed', 'intake_review', 'admin').allowed, false);

// 3. Risk scoring explainability check (Mary Wanjiku showcase case)
const mary = db.cases.find((c) => c.reference === 'ACC-2026-000142')!;
assert.ok(mary, 'Mary Wanjiku case must exist');
const risk = calculateRiskScore(mary, db.cases);
assert.ok(risk.riskScore >= 45, 'Mary case should score High risk');
assert.equal(risk.priority, 'High');
assert.ok(risk.riskBreakdown.some((b) => b.rule === 'repeat_advocate_3plus'), 'Repeat advocate flag should trigger');

// 4. Deterministic AI intake fallback validation (Kiswahili)
const intake = deterministicIntakeFallback(mary.narrative);
assert.equal(intake.category, 'client_funds');
assert.ok(intake.completenessScore >= 60);
assert.ok(intake.englishTranslation !== null);

// 5. Audit log SHA-256 chain integrity & tamper detection
const chainOk = verifyAuditChain(db.auditLog);
assert.equal(chainOk.valid, true, 'Initial audit chain must be valid');
appendAuditEntry(db.auditLog, {
  actorId: 'usr_admin_1',
  actorName: 'Admin',
  actorRole: 'admin',
  action: 'TEST_EVENT',
  targetType: 'system',
  targetId: 'verify',
  summary: 'Verification test entry',
});
assert.equal(verifyAuditChain(db.auditLog).valid, true);
const tampered = structuredClone(db.auditLog);
tampered[1].summary = 'Tampered record';
assert.equal(verifyAuditChain(tampered).valid, false, 'Tampered audit chain must fail verification');

// 6. OTP hash determinism check
assert.equal(hashOtp('123456'), hashOtp('123456'));
assert.notEqual(hashOtp('123456'), hashOtp('654321'));

console.log('ALL VERIFICATION CHECKS PASSED!');
