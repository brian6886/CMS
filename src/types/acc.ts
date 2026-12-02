export type UserRole =
  | 'visitor'
  | 'complainant'
  | 'advocate'
  | 'intake_officer'
  | 'case_officer'
  | 'commissioner'
  | 'supervisor'
  | 'admin'
  | 'auditor';

export type CaseStatus =
  | 'draft'
  | 'submitted'
  | 'intake_review'
  | 'info_requested'
  | 'admitted'
  | 'rejected'
  | 'advocate_notified'
  | 'response_received'
  | 'under_investigation'
  | 'hearing'
  | 'decision'
  | 'decision_issued'
  | 'closed'
  | 'appealed';

export type ComplaintCategory =
  | 'client_funds'
  | 'negligence'
  | 'delay'
  | 'abandonment'
  | 'fees'
  | 'conflict'
  | 'confidentiality'
  | 'misleading'
  | 'conduct'
  | 'unclear';

export type UrgencyFlag =
  | 'client_money_at_risk'
  | 'court_deadline_imminent'
  | 'vulnerable_complainant'
  | 'ongoing_harm';

export type PriorityLevel = 'High' | 'Medium' | 'Low';
export type VisibilityLevel = 'internal' | 'complainant' | 'advocate' | 'all';
export type AiFeedbackStatus = 'pending' | 'accepted' | 'edited' | 'rejected';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  passwordHash: string;
  nationalIdEncrypted?: string;
  advocatePcNumber?: string;
  preferredLang: 'en' | 'sw';
  active: boolean;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  advocatePcNumber?: string;
  preferredLang: 'en' | 'sw';
}

export interface AdvocateRecord {
  id: string;
  name: string;
  pcNumber: string;
  firm: string;
  county: string;
  email: string;
  phone: string;
  status: 'Active' | 'Suspended' | 'Inactive';
  admittedYear: number;
}

export interface RiskBreakdownItem {
  rule: string;
  label: string;
  points: number;
  reason: string;
}

export interface CaseDocument {
  id: string;
  caseId: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedByRole: UserRole;
  shareableWithAdvocate: boolean;
  visibility: VisibilityLevel;
  scanStatus: 'clean' | 'scanning' | 'flagged';
  ocrText: string;
  version: number;
  createdAt: string;
}

export interface CaseEvent {
  id: string;
  caseId: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  type: 'status_change' | 'note' | 'document' | 'message' | 'hearing' | 'decision' | 'ai_action' | 'extension';
  summary: string;
  details?: string;
  visibility: VisibilityLevel;
}

export interface CaseMessage {
  id: string;
  caseId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  recipientSide: 'complainant' | 'advocate' | 'staff';
  body: string;
  createdAt: string;
}

export interface InvestigationTask {
  id: string;
  caseId: string;
  title: string;
  assigneeId: string;
  assigneeName: string;
  dueAt: string;
  completed: boolean;
  createdAt: string;
}

export interface InvestigationFact {
  id: string;
  caseId: string;
  who: string;
  what: string;
  when: string;
  amountKes?: number | null;
  sourceDoc: string;
}

export interface CaseHearing {
  id: string;
  caseId: string;
  title: string;
  scheduledAt: string;
  location: string;
  panelChair: string;
  status: 'scheduled' | 'completed' | 'adjourned';
  minutes?: string;
  outcome?: string;
}

export interface AdvocateResponse {
  id: string;
  caseId: string;
  advocateId: string;
  advocateName: string;
  plea: 'admit' | 'deny' | 'partially_admit';
  narrative: string;
  proposedSettlement?: string;
  submittedAt: string;
}

export interface ExtensionRequest {
  id: string;
  caseId: string;
  requestedDays: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  reviewedBy?: string;
}

export interface CaseDecision {
  id: string;
  caseId: string;
  finding: 'substantiated' | 'partly_substantiated' | 'unsubstantiated';
  orders: string[];
  reasons: string;
  draftedBy: string;
  draftedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  letterText: string;
  status: 'draft' | 'approved' | 'issued';
}

export interface IntakeAnalysisResult {
  category: ComplaintCategory;
  categoryConfidence: number;
  urgencyFlags: UrgencyFlag[];
  entities: {
    advocateName: string | null;
    firm: string | null;
    amountKes: number | null;
    dates: string[];
    courtCaseNumbers: string[];
    locations: string[];
  };
  englishTranslation: string | null;
  missingInformation: string[];
  followUpQuestions: string[];
  completenessScore: number;
  model: string;
  promptVersion: string;
  fallbackUsed?: boolean;
}

export interface CaseSummaryResult {
  summary: string;
  allegations: { point: string; source: string }[];
  advocateDefences: { point: string; source: string }[];
  chronology: { date: string; event: string; source: string }[];
  contradictions: { topic: string; complainantSays: string; advocateSays: string }[];
  keyAmountsKes: { label: string; amount: number }[];
  suggestedNextSteps: string[];
  model: string;
  promptVersion: string;
}

export interface CaseAiOutputRecord {
  id: string;
  caseId: string;
  module: 'intake' | 'summary' | 'draft_letter' | 'similar_cases';
  model: string;
  promptVersion: string;
  confidence: number;
  outputJson: unknown;
  feedbackStatus: AiFeedbackStatus;
  feedbackActor?: string;
  feedbackNotes?: string;
  createdAt: string;
}

export interface CaseRecord {
  id: string;
  reference: string;
  complainantId: string;
  complainantName: string;
  complainantPhone: string;
  complainantEmail: string;
  preferredLang: 'en' | 'sw';
  contactChannel: 'sms' | 'email' | 'both';
  vulnerableFlag: boolean;
  advocateId: string | null;
  advocateName: string;
  advocatePcNumber: string;
  advocateFirm: string;
  county: string;
  category: ComplaintCategory;
  status: CaseStatus;
  narrative: string;
  narrativeEn: string;
  remediesSought: string[];
  amountKes: number | null;
  urgencyFlags: UrgencyFlag[];
  completeness: number;
  priority: PriorityLevel;
  riskScore: number;
  riskBreakdown: RiskBreakdownItem[];
  assignedToId: string | null;
  assignedToName: string | null;
  dueAt: string | null;
  slaBreached: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt?: string | null;
  mergedIntoCaseId?: string | null;
  intakeAi?: IntakeAnalysisResult | null;
  summaryAi?: CaseSummaryResult | null;
  advocateResponse?: AdvocateResponse | null;
  extensionRequests: ExtensionRequest[];
  documents: CaseDocument[];
  events: CaseEvent[];
  messages: CaseMessage[];
  tasks: InvestigationTask[];
  facts: InvestigationFact[];
  hearings: CaseHearing[];
  decision?: CaseDecision | null;
  appealNote?: string | null;
}

export interface AuditLogEntry {
  id: string;
  seq: number;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  prevHash: string;
  hash: string;
}

export interface SlaRule {
  stage: string;
  label: string;
  days: number;
  escalateTo: 'supervisor' | 'commissioner';
}

export interface LetterTemplate {
  id: string;
  name: string;
  type: 'acknowledgement' | 'info_request' | 'advocate_notice' | 'hearing_notice' | 'decision_letter';
  subject: string;
  body: string;
  updatedAt: string;
}

export interface KbPassage {
  id: string;
  title: string;
  titleSw: string;
  category: string;
  content: string;
  contentSw: string;
  placeholderNotice?: boolean;
}

export interface SmsLogEntry {
  id: string;
  toPhone: string;
  recipientName: string;
  caseReference?: string;
  message: string;
  channel: 'sms' | 'email';
  sentAt: string;
}

export interface BenchmarkCase {
  id: string;
  narrative: string;
  language: 'en' | 'sw' | 'mixed';
  groundTruthCategory: ComplaintCategory;
  amountKes: number | null;
}
