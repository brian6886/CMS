import type {
  CaseRecord,
  CaseStatus,
  PriorityLevel,
  RiskBreakdownItem,
  SlaRule,
  UserRole,
  VisibilityLevel,
} from '../src/types/acc.ts';

export const ALLOWED_TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  draft: ['submitted'],
  submitted: ['intake_review'],
  intake_review: ['info_requested', 'admitted', 'rejected'],
  info_requested: ['intake_review', 'closed'],
  admitted: ['advocate_notified', 'under_investigation'],
  rejected: ['closed', 'appealed'],
  advocate_notified: ['response_received', 'under_investigation'],
  response_received: ['under_investigation', 'hearing', 'decision'],
  under_investigation: ['hearing', 'decision'],
  hearing: ['under_investigation', 'decision'],
  decision: ['decision_issued'],
  decision_issued: ['closed', 'appealed'],
  closed: ['appealed'],
  appealed: ['under_investigation', 'decision', 'closed'],
};

export const ROLE_TRANSITION_PERMISSIONS: Record<CaseStatus, UserRole[]> = {
  draft: ['complainant', 'admin'],
  submitted: ['complainant', 'intake_officer', 'admin'],
  intake_review: ['complainant', 'intake_officer', 'supervisor', 'admin'],
  info_requested: ['intake_officer', 'case_officer', 'supervisor', 'admin'],
  admitted: ['intake_officer', 'supervisor', 'admin'],
  rejected: ['intake_officer', 'supervisor', 'admin'],
  advocate_notified: ['case_officer', 'intake_officer', 'supervisor', 'admin'],
  response_received: ['advocate', 'case_officer', 'supervisor', 'admin'],
  under_investigation: ['case_officer', 'supervisor', 'commissioner', 'admin'],
  hearing: ['case_officer', 'commissioner', 'supervisor', 'admin'],
  decision: ['case_officer', 'commissioner', 'admin'],
  decision_issued: ['commissioner', 'admin'],
  closed: ['supervisor', 'commissioner', 'admin'],
  appealed: ['complainant', 'admin'],
};

export function canTransition(
  current: CaseStatus,
  next: CaseStatus,
  actorRole: UserRole
): { allowed: boolean; reason?: string } {
  const validTargets = ALLOWED_TRANSITIONS[current] || [];
  if (!validTargets.includes(next)) {
    return {
      allowed: false,
      reason: `Transition from "${current}" to "${next}" is not permitted by ACC workflow rules.`,
    };
  }
  const permittedRoles = ROLE_TRANSITION_PERMISSIONS[next] || [];
  if (!permittedRoles.includes(actorRole)) {
    return {
      allowed: false,
      reason: `Role "${actorRole}" is not authorized to move a case to "${next}".`,
    };
  }
  return { allowed: true };
}

export function computeSlaDueAt(status: CaseStatus, slaRules: SlaRule[], fromDate = new Date()): string | null {
  let days = 0;
  if (status === 'intake_review' || status === 'submitted') {
    days = slaRules.find((r) => r.stage === 'intake_review')?.days ?? 3;
  } else if (status === 'advocate_notified') {
    days = slaRules.find((r) => r.stage === 'advocate_response')?.days ?? 14;
  } else if (status === 'info_requested') {
    days = slaRules.find((r) => r.stage === 'info_requested')?.days ?? 7;
  } else if (status === 'decision_issued') {
    days = slaRules.find((r) => r.stage === 'appeal_window')?.days ?? 30;
  } else {
    return null;
  }
  const d = new Date(fromDate.getTime() + days * 24 * 60 * 60 * 1000);
  return d.toISOString();
}

export function calculateRiskScore(
  c: Pick<
    CaseRecord,
    'category' | 'amountKes' | 'urgencyFlags' | 'vulnerableFlag' | 'createdAt' | 'advocateId' | 'advocateName'
  >,
  allCases: CaseRecord[]
): { riskScore: number; priority: PriorityLevel; riskBreakdown: RiskBreakdownItem[] } {
  const breakdown: RiskBreakdownItem[] = [];

  if (c.urgencyFlags.includes('client_money_at_risk') || c.category === 'client_funds') {
    breakdown.push({
      rule: 'client_money_at_risk',
      label: 'Client Money at Risk',
      points: 30,
      reason: 'Complaint involves withheld or misappropriated client funds.',
    });
  }

  if ((c.amountKes ?? 0) >= 1_000_000) {
    breakdown.push({
      rule: 'amount_1m_plus',
      label: 'Amount >= KES 1,000,000',
      points: 20,
      reason: `Claimed sum of KES ${(c.amountKes ?? 0).toLocaleString()} exceeds high-value threshold.`,
    });
  }

  if (c.urgencyFlags.includes('court_deadline_imminent')) {
    breakdown.push({
      rule: 'court_deadline_imminent',
      label: 'Imminent Court Deadline',
      points: 20,
      reason: 'Time-sensitive court filing or limitation deadline flagged.',
    });
  }

  if (c.vulnerableFlag || c.urgencyFlags.includes('vulnerable_complainant')) {
    breakdown.push({
      rule: 'vulnerable_complainant',
      label: 'Vulnerable Complainant',
      points: 15,
      reason: 'Complainant requires priority safeguarding (e.g. elderly, widowed, minor, disability).',
    });
  }

  if (c.urgencyFlags.includes('ongoing_harm')) {
    breakdown.push({
      rule: 'ongoing_harm',
      label: 'Ongoing Harm',
      points: 15,
      reason: 'Active ongoing prejudice to client property, liberty, or legal standing.',
    });
  }

  const twelveMonthsAgo = Date.now() - 365 * 24 * 60 * 60 * 1000;
  const priorCount = allCases.filter((other) => {
    const matchAdv =
      (c.advocateId && other.advocateId === c.advocateId) ||
      (c.advocateName && other.advocateName.toLowerCase() === c.advocateName.toLowerCase());
    return matchAdv && new Date(other.createdAt).getTime() >= twelveMonthsAgo;
  }).length;

  if (priorCount >= 3) {
    breakdown.push({
      rule: 'repeat_advocate_3plus',
      label: '3+ Prior Complaints (12m)',
      points: 15,
      reason: `${priorCount} complaints recorded against this advocate within 12 months.`,
    });
  }

  const ageDays = (Date.now() - new Date(c.createdAt).getTime()) / (24 * 60 * 60 * 1000);
  if (ageDays > 30) {
    breakdown.push({
      rule: 'waiting_over_30_days',
      label: 'Waiting Over 30 Days',
      points: 10,
      reason: `Case has been open for ${Math.floor(ageDays)} days.`,
    });
  }

  const riskScore = breakdown.reduce((sum, item) => sum + item.points, 0);
  const priority: PriorityLevel = riskScore >= 45 ? 'High' : riskScore >= 20 ? 'Medium' : 'Low';
  return { riskScore, priority, riskBreakdown: breakdown };
}

// Lightweight multilingual TF-style cosine similarity for duplicate & similar-case retrieval
const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'has', 'had', 'was', 'were',
  'na', 'ya', 'wa', 'kwa', 'ni', 'katika', 'hii', 'hiyo', 'yangu', 'wangu', 'advocate', 'lawyer',
  'wakili', 'kesi', 'case', 'my', 'our', 'his', 'her', 'they', 'them', 'not', 'but', 'are',
]);

function tokenize(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
  for (const w of words) {
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return counts;
}

export function computeTextSimilarity(a: string, b: string): number {
  const mapA = tokenize(a);
  const mapB = tokenize(b);
  if (mapA.size === 0 || mapB.size === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of mapA) {
    normA += v * v;
    const vb = mapB.get(k);
    if (vb) dot += v * vb;
  }
  for (const [, v] of mapB) {
    normB += v * v;
  }
  if (normA === 0 || normB === 0) return 0;
  return Number((dot / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(4));
}

export function findPossibleDuplicates(
  target: CaseRecord,
  allCases: CaseRecord[],
  threshold = 0.55
): { caseId: string; reference: string; similarity: number; advocateName: string; status: CaseStatus; summary: string }[] {
  const targetText = `${target.narrativeEn || target.narrative} ${target.advocateName} ${target.amountKes ?? ''}`;
  return allCases
    .filter((c) => c.id !== target.id && !c.mergedIntoCaseId)
    .map((c) => {
      const candidateText = `${c.narrativeEn || c.narrative} ${c.advocateName} ${c.amountKes ?? ''}`;
      let sim = computeTextSimilarity(targetText, candidateText);
      if (
        c.advocateName.toLowerCase() === target.advocateName.toLowerCase() &&
        c.category === target.category
      ) {
        sim = Math.min(0.99, Number((sim + 0.12).toFixed(4)));
      }
      return {
        caseId: c.id,
        reference: c.reference,
        similarity: sim,
        advocateName: c.advocateName,
        status: c.status,
        summary: (c.narrativeEn || c.narrative).slice(0, 140) + '...',
      };
    })
    .filter((m) => m.similarity >= threshold)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 4);
}

export function findSimilarClosedCases(
  target: CaseRecord,
  allCases: CaseRecord[]
): {
  caseId: string;
  reference: string;
  category: string;
  county: string;
  amountKes: number | null;
  finding: string;
  orders: string[];
  similarity: number;
  narrativeExcerpt: string;
}[] {
  const targetText = `${target.narrativeEn || target.narrative} ${target.category}`;
  return allCases
    .filter((c) => c.id !== target.id && (c.status === 'closed' || c.status === 'decision_issued') && c.decision)
    .map((c) => {
      let sim = computeTextSimilarity(targetText, `${c.narrativeEn || c.narrative} ${c.category}`);
      if (c.category === target.category) sim = Math.min(0.98, Number((sim + 0.18).toFixed(4)));
      return {
        caseId: c.id,
        reference: c.reference,
        category: c.category,
        county: c.county,
        amountKes: c.amountKes,
        finding: c.decision!.finding,
        orders: c.decision!.orders,
        similarity: sim,
        narrativeExcerpt: (c.narrativeEn || c.narrative).slice(0, 170) + '...',
      };
    })
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 4);
}

export function defaultVisibilityForStatus(status: CaseStatus): VisibilityLevel {
  if (status === 'intake_review' || status === 'under_investigation') return 'all';
  if (status === 'info_requested') return 'complainant';
  if (status === 'advocate_notified') return 'all';
  return 'all';
}
