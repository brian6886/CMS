import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Command,
  FileText,
  Printer,
  Search,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { StatusLabel } from '../components/ScalesLogo';
import { useApp } from '../context/AppContext';
import { CATEGORY_LABELS } from '../i18n/translations';
import type { CaseRecord, CaseStatus, ComplaintCategory } from '../types/acc';

type QueueTab = 'all' | 'intake' | 'my' | 'unassigned' | 'overdue' | 'awaiting_advocate' | 'awaiting_complainant' | 'hearings';
type CaseTab = 'overview' | 'timeline' | 'documents' | 'communications' | 'notes' | 'hearings' | 'decision' | 'ai';

interface DuplicateMatch {
  caseId: string;
  reference: string;
  similarity: number;
  advocateName: string;
  status: string;
  summary: string;
}

interface SimilarCaseMatch {
  caseId: string;
  reference: string;
  category: string;
  county: string;
  amountKes: number | null;
  finding: string;
  orders: string[];
  similarity: number;
  narrativeExcerpt: string;
}

export const StaffWorkspace: React.FC = () => {
  const { apiFetch, user, lang } = useApp();
  const [queueTab, setQueueTab] = useState<QueueTab>('all');
  const [searchQ, setSearchQ] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Command palette (Ctrl+K)
  const [cmdOpen, setCmdOpen] = useState(false);

  // Case File 360 state
  const [activeCase, setActiveCase] = useState<CaseRecord | null>(null);
  const [caseTab, setCaseTab] = useState<CaseTab>('overview');
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [similarCases, setSimilarCases] = useState<SimilarCaseMatch[]>([]);
  const [priorAdvCount, setPriorAdvCount] = useState(0);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  // Intake decision controls
  const [intakeCategory, setIntakeCategory] = useState<ComplaintCategory>('client_funds');
  const [intakeNotes, setIntakeNotes] = useState('');

  // Tasks & Facts
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [factWho, setFactWho] = useState('');
  const [factWhat, setFactWhat] = useState('');
  const [factWhen, setFactWhen] = useState('');
  const [factAmt, setFactAmt] = useState('');
  const [newMsg, setNewMsg] = useState('');

  // Hearings
  const [hrgTitle, setHrgTitle] = useState('');
  const [hrgDate, setHrgDate] = useState('2026-12-15T10:00');
  const [hrgLocation, setHrgLocation] = useState('ACC Hearing Room 1, Nairobi');

  // Decision
  const [decFinding, setDecFinding] = useState<'substantiated' | 'partly_substantiated' | 'unsubstantiated'>('substantiated');
  const [decOrders, setDecOrders] = useState('Refund verified client proceeds within 21 days; Formal admonishment issued.');
  const [decReasons, setDecReasons] = useState('');
  const [decLetterText, setDecLetterText] = useState('');

  // AI Panel
  const [aiBusy, setAiBusy] = useState(false);
  const [draftedLetter, setDraftedLetter] = useState('');
  const [letterTplType, setLetterTplType] = useState('advocate_notice');
  const [similarExplanations, setSimilarExplanations] = useState<Record<string, string>>({});

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ tab: queueTab });
      if (searchQ) params.set('q', searchQ);
      if (priorityFilter) params.set('priority', priorityFilter);
      const res = await apiFetch(`/api/cases?${params.toString()}`);
      const data = await res.json();
      setCases(data.cases || []);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, queueTab, searchQ, priorityFilter]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openCase = async (id: string) => {
    setActionErr('');
    setActionMsg('');
    const res = await apiFetch(`/api/cases/${id}`);
    const data = await res.json();
    if (res.ok) {
      const c = data.case as CaseRecord;
      setActiveCase(c);
      setDuplicates(data.duplicates || []);
      setSimilarCases(data.similarCases || []);
      setPriorAdvCount(data.priorAdvocateCount || 0);
      setIntakeCategory(c.category);
      setCaseTab(c.status === 'intake_review' ? 'overview' : 'overview');
      if (c.decision) {
        setDecFinding(c.decision.finding);
        setDecOrders(c.decision.orders.join('; '));
        setDecReasons(c.decision.reasons);
        setDecLetterText(c.decision.letterText);
      } else {
        setDecReasons('');
        setDecLetterText('');
      }
    }
  };

  const handleIntakeAction = async (action: 'accept' | 'return' | 'reject' | 'merge', mergeTargetId?: string) => {
    if (!activeCase) return;
    setActionErr('');
    const aiSuggested = activeCase.intakeAi?.category;
    const aiFeedback = aiSuggested ? (aiSuggested === intakeCategory ? 'accepted' : 'edited') : undefined;
    const res = await apiFetch(`/api/cases/${activeCase.id}/intake-decision`, {
      method: 'POST',
      body: JSON.stringify({
        action,
        category: intakeCategory,
        notes: intakeNotes,
        mergeTargetId,
        aiFeedback,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionErr(data.error || 'Action failed.');
      return;
    }
    setActiveCase(data.case);
    setActionMsg(`Intake decision "${action}" recorded and notification dispatched.`);
    loadQueue();
  };

  const handleNotifyAdvocate = async () => {
    if (!activeCase) return;
    setActionErr('');
    const res = await apiFetch(`/api/cases/${activeCase.id}/notify-advocate`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      setActionErr(data.error || 'Failed to notify advocate.');
      return;
    }
    setActiveCase(data.case);
    setActionMsg('Statutory Notice dispatched to respondent advocate (14-day SLA started).');
    loadQueue();
  };

  const handleTransition = async (newStatus: CaseStatus, summary?: string) => {
    if (!activeCase) return;
    setActionErr('');
    const res = await apiFetch(`/api/cases/${activeCase.id}/transition`, {
      method: 'POST',
      body: JSON.stringify({ newStatus, summary }),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionErr(data.error || 'Transition not permitted.');
      return;
    }
    setActiveCase(data.case);
    setActionMsg(`Status transitioned to "${newStatus}".`);
    loadQueue();
  };

  const handleRunSummary = async () => {
    if (!activeCase) return;
    setAiBusy(true);
    try {
      const res = await apiFetch(`/api/cases/${activeCase.id}/ai-summary`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setActiveCase((prev) => (prev ? { ...prev, summaryAi: data.summary } : prev));
        setActionMsg('AI neutral case summary generated and ready for human review.');
      }
    } finally {
      setAiBusy(false);
    }
  };

  const handleDraftLetter = async () => {
    if (!activeCase) return;
    setAiBusy(true);
    try {
      const res = await apiFetch(`/api/cases/${activeCase.id}/ai-draft-letter`, {
        method: 'POST',
        body: JSON.stringify({ type: letterTplType }),
      });
      const data = await res.json();
      if (res.ok) {
        setDraftedLetter(data.draftText);
        if (letterTplType === 'decision_letter') setDecLetterText(data.draftText);
      }
    } finally {
      setAiBusy(false);
    }
  };

  const handleAiFeedback = async (module: string, status: 'accepted' | 'edited' | 'rejected') => {
    if (!activeCase) return;
    await apiFetch('/api/ai/feedback', {
      method: 'POST',
      body: JSON.stringify({ caseId: activeCase.id, module, status }),
    });
    setActionMsg(`Recorded staff feedback: AI ${module} marked "${status}".`);
  };

  const handleExplainSimilar = async (past: SimilarCaseMatch) => {
    if (!activeCase) return;
    const res = await apiFetch(`/api/cases/${activeCase.id}/ai-similar-explain`, {
      method: 'POST',
      body: JSON.stringify({ pastCase: past }),
    });
    const data = await res.json();
    if (res.ok) {
      setSimilarExplanations((p) => ({ ...p, [past.caseId]: data.explanation }));
    }
  };

  const slaIndicator = (c: CaseRecord) => {
    if (c.status === 'closed' || c.status === 'rejected') return <span className="text-xs text-slate-400">Closed</span>;
    if (c.slaBreached) return <span className="text-xs font-semibold text-red-700 dark:text-red-400">Red · Overdue</span>;
    if (c.dueAt && new Date(c.dueAt).getTime() - Date.now() < 48 * 3600_000) {
      return <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Amber · Due Soon</span>;
    }
    return <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Green · On Track</span>;
  };

  // ==================== CASE FILE 360 VIEW ====================
  if (activeCase) {
    const isIntake = activeCase.status === 'intake_review' || activeCase.status === 'submitted';

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Breadcrumb / Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveCase(null)}
              className="p-2 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Back to work queue"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-lg font-bold text-[#0B2447] dark:text-[#C9A227]">
                  {activeCase.reference}
                </span>
                <StatusLabel status={activeCase.status} lang={lang} />
                <span
                  className={`text-xs font-mono font-semibold px-2 py-0.5 rounded border ${
                    activeCase.priority === 'High'
                      ? 'bg-red-50 text-red-800 border-red-200'
                      : activeCase.priority === 'Medium'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {activeCase.priority} Priority (Risk {activeCase.riskScore})
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {activeCase.complainantName} vs. {activeCase.advocateName} ({activeCase.advocatePcNumber}) · {activeCase.county} County
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            {activeCase.status === 'admitted' && (
              <button
                type="button"
                onClick={handleNotifyAdvocate}
                className="px-4 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded-md hover:bg-[#123262]"
              >
                Notify Respondent Advocate (14d SLA)
              </button>
            )}
            {activeCase.status === 'response_received' && (
              <button
                type="button"
                onClick={() => handleTransition('under_investigation', 'Investigation opened by Case Officer.')}
                className="px-4 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded-md"
              >
                Start Investigation
              </button>
            )}
            {activeCase.status === 'decision_issued' && (
              <button
                type="button"
                onClick={() => handleTransition('closed', 'Determination complied with and file closed.')}
                className="px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-md"
              >
                Approve &amp; Close File
              </button>
            )}
          </div>
        </div>

        {actionMsg && (
          <div className="p-3 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
            {actionMsg}
          </div>
        )}
        {actionErr && (
          <div className="p-3 rounded bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {actionErr}
          </div>
        )}

        {/* 8 Case File Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800 pb-px no-print">
          {(
            [
              ['overview', isIntake ? 'Intake Split Review' : 'Overview'],
              ['timeline', `Timeline (${activeCase.events.length})`],
              ['documents', `Documents (${activeCase.documents.length})`],
              ['communications', `Communications (${activeCase.messages.length})`],
              ['notes', `Investigation & Tasks (${activeCase.tasks.length})`],
              ['hearings', `Hearings (${activeCase.hearings.length})`],
              ['decision', 'Decision & Orders'],
              ['ai', 'AI Panel & Precedents'],
            ] as [CaseTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCaseTab(id)}
              className={`px-3.5 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                caseTab === id
                  ? 'border-[#0B2447] dark:border-[#C9A227] text-[#0B2447] dark:text-[#C9A227] font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW / INTAKE SPLIT VIEW */}
        {caseTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Citizen Complaint & Evidence */}
            <div className="lg:col-span-7 space-y-5">
              <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Original Narrative ({activeCase.preferredLang.toUpperCase()})</span>
                  <span className="font-mono">
                    {activeCase.amountKes ? `Claimed: KES ${activeCase.amountKes.toLocaleString()}` : 'Non-monetary'}
                  </span>
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {activeCase.narrative}
                </p>
                {activeCase.narrativeEn && activeCase.narrativeEn !== activeCase.narrative && (
                  <div className="p-3.5 rounded bg-slate-50 dark:bg-[#071426] border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                    <div className="font-semibold text-slate-600 dark:text-slate-300">English Translation</div>
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{activeCase.narrativeEn}</p>
                  </div>
                )}
              </div>

              {activeCase.advocateResponse && (
                <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Respondent Advocate Reply (Plea: {activeCase.advocateResponse.plea})
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-100">
                    {activeCase.advocateResponse.narrative}
                  </p>
                </div>
              )}

              {activeCase.extensionRequests.filter((e) => e.status === 'pending').map((ext) => (
                <div key={ext.id} className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <strong>Pending Extension Request (+{ext.requestedDays} days):</strong> {ext.reason}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await apiFetch(`/api/cases/${activeCase.id}/extension-review`, {
                          method: 'POST',
                          body: JSON.stringify({ extensionId: ext.id, decision: 'approved' }),
                        });
                        if (r.ok) setActiveCase((await r.json()).case);
                      }}
                      className="px-3 py-1 bg-[#0B2447] text-white rounded"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await apiFetch(`/api/cases/${activeCase.id}/extension-review`, {
                          method: 'POST',
                          body: JSON.stringify({ extensionId: ext.id, decision: 'rejected' }),
                        });
                        if (r.ok) setActiveCase((await r.json()).case);
                      }}
                      className="px-3 py-1 border border-slate-300 rounded"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Right: Explainable Risk, Repeat Pattern, Duplicates & Intake Actions */}
            <div className="lg:col-span-5 space-y-5">
              {/* Repeat-Advocate Alert */}
              {priorAdvCount >= 2 && (
                <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Pattern Alert: Repeat Advocate ({priorAdvCount + 1} complaints in 12 months)</span>
                  </div>
                  <p className="text-xs text-amber-800 dark:text-amber-200">
                    Presented as a supervisory pattern alert only — assess each file strictly on its documented evidence.
                  </p>
                </div>
              )}

              {/* Explainable Risk Score Breakdown */}
              <div className="p-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Explainable Risk Breakdown
                  </h3>
                  <span className="font-mono text-sm font-bold text-[#0B2447] dark:text-[#C9A227]">
                    {activeCase.riskScore} pts · {activeCase.priority}
                  </span>
                </div>
                {activeCase.riskBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-500">No elevated risk factors triggered.</p>
                ) : (
                  <div className="space-y-2">
                    {activeCase.riskBreakdown.map((rb) => (
                      <div key={rb.rule} className="flex items-start justify-between gap-2 text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
                        <div>
                          <div className="font-medium text-slate-800 dark:text-slate-100">{rb.label}</div>
                          <div className="text-slate-500 text-[11px]">{rb.reason}</div>
                        </div>
                        <span className="font-mono font-semibold text-[#0B2447] dark:text-[#C9A227] shrink-0">
                          +{rb.points}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Possible Duplicates */}
              {duplicates.length > 0 && (
                <div className="p-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Possible Duplicate Matters
                  </h3>
                  {duplicates.map((dup) => (
                    <div key={dup.caseId} className="p-2.5 rounded border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold">{dup.reference}</span>
                        <span className="font-mono text-amber-700">{Math.round(dup.similarity * 100)}% match</span>
                      </div>
                      <p className="text-slate-500">{dup.summary}</p>
                      {isIntake && (
                        <button
                          type="button"
                          onClick={() => handleIntakeAction('merge', dup.caseId)}
                          className="text-[11px] font-semibold text-[#0B2447] dark:text-[#C9A227] underline"
                        >
                          Merge into {dup.reference}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Intake Screening Controls */}
              {isIntake && (
                <div className="p-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Intake Officer Screening Decision
                  </h3>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">
                      Confirm Category {activeCase.intakeAi ? `(AI suggested: ${activeCase.intakeAi.category} · ${Math.round(activeCase.intakeAi.categoryConfidence * 100)}%)` : ''}
                    </label>
                    <select
                      value={intakeCategory}
                      onChange={(e) => setIntakeCategory(e.target.value as ComplaintCategory)}
                      className="w-full px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={intakeNotes}
                    onChange={(e) => setIntakeNotes(e.target.value)}
                    placeholder="Screening notes or message to complainant..."
                    className="w-full p-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleIntakeAction('accept')}
                      className="py-2 bg-[#0B2447] text-white text-xs font-semibold rounded hover:bg-[#123262]"
                    >
                      Admit Case
                    </button>
                    <button
                      type="button"
                      onClick={() => handleIntakeAction('return')}
                      className="py-2 border border-amber-500 text-amber-800 dark:text-amber-300 text-xs font-semibold rounded hover:bg-amber-50"
                    >
                      Request Info
                    </button>
                    <button
                      type="button"
                      onClick={() => handleIntakeAction('reject')}
                      className="py-2 border border-red-400 text-red-700 dark:text-red-300 text-xs font-semibold rounded hover:bg-red-50"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: TIMELINE */}
        {caseTab === 'timeline' && (
          <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
            {activeCase.events.map((ev) => (
              <div key={ev.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">{ev.summary}</div>
                  <div className="text-slate-500 mt-0.5">
                    {ev.actorName} ({ev.actorRole}) · Visibility: <span className="font-mono">{ev.visibility}</span>
                  </div>
                </div>
                <span className="font-mono text-slate-400 shrink-0">
                  {new Date(ev.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: DOCUMENTS */}
        {caseTab === 'documents' && (
          <div className="space-y-4">
            {activeCase.documents.map((doc) => (
              <div key={doc.id} className="p-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-[#C9A227]" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">{doc.title}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        [doc:{doc.id}] · {doc.fileName} · v{doc.version} · Scan: {doc.scanStatus}
                      </div>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={doc.shareableWithAdvocate}
                      onChange={async (e) => {
                        const r = await apiFetch(`/api/cases/${activeCase.id}/documents/${doc.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ shareableWithAdvocate: e.target.checked }),
                        });
                        if (r.ok) setActiveCase((await r.json()).case);
                      }}
                    />
                    <span>Shareable with Advocate</span>
                  </label>
                </div>
                <div className="p-3 rounded bg-slate-50 dark:bg-[#071426] text-xs font-mono text-slate-600 dark:text-slate-300">
                  OCR Text: {doc.ocrText}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 4: COMMUNICATIONS */}
        {caseTab === 'communications' && (
          <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {activeCase.messages.length === 0 ? (
                <p className="text-xs text-slate-500">No messages recorded yet.</p>
              ) : (
                activeCase.messages.map((m) => (
                  <div key={m.id} className="p-3 rounded border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                    <div className="flex justify-between text-slate-500">
                      <strong>{m.senderName} ({m.senderRole}) → {m.recipientSide}</strong>
                      <span className="font-mono">{new Date(m.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-slate-800 dark:text-slate-100">{m.body}</p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newMsg.trim()) return;
                const r = await apiFetch(`/api/cases/${activeCase.id}/messages`, {
                  method: 'POST',
                  body: JSON.stringify({ body: newMsg, recipientSide: 'complainant' }),
                });
                if (r.ok) {
                  setActiveCase((await r.json()).case);
                  setNewMsg('');
                }
              }}
              className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-800"
            >
              <input
                type="text"
                value={newMsg}
                onChange={(e) => setNewMsg(e.target.value)}
                placeholder="Send official message to party..."
                className="flex-1 px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              />
              <button type="submit" className="px-4 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded">
                Send
              </button>
            </form>
          </div>
        )}

        {/* TAB 5: INVESTIGATION NOTES, TASKS & FACTS */}
        {caseTab === 'notes' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
              <h3 className="text-sm font-semibold">Investigation Tasks</h3>
              <div className="space-y-2">
                {activeCase.tasks.map((t) => (
                  <label key={t.id} className="flex items-center gap-3 p-2.5 rounded border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={t.completed}
                      onChange={async (e) => {
                        const r = await apiFetch(`/api/cases/${activeCase.id}/tasks/${t.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ completed: e.target.checked }),
                        });
                        if (r.ok) setActiveCase((await r.json()).case);
                      }}
                    />
                    <span className={t.completed ? 'line-through text-slate-400' : ''}>{t.title}</span>
                  </label>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newTaskTitle.trim()) return;
                  const r = await apiFetch(`/api/cases/${activeCase.id}/tasks`, {
                    method: 'POST',
                    body: JSON.stringify({ title: newTaskTitle }),
                  });
                  if (r.ok) {
                    setActiveCase((await r.json()).case);
                    setNewTaskTitle('');
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Add investigation task..."
                  className="flex-1 px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                />
                <button type="submit" className="px-3.5 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded">
                  Add
                </button>
              </form>
            </div>

            <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
              <h3 className="text-sm font-semibold">Verified Facts Table</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                      <th className="py-1.5">Who</th>
                      <th className="py-1.5">What</th>
                      <th className="py-1.5">When</th>
                      <th className="py-1.5 text-right">KES</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeCase.facts.map((f) => (
                      <tr key={f.id}>
                        <td className="py-2 font-medium">{f.who}</td>
                        <td className="py-2">{f.what}</td>
                        <td className="py-2 font-mono">{f.when}</td>
                        <td className="py-2 font-mono text-right">{f.amountKes ? f.amountKes.toLocaleString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await apiFetch(`/api/cases/${activeCase.id}/facts`, {
                    method: 'POST',
                    body: JSON.stringify({ who: factWho, what: factWhat, when: factWhen, amountKes: factAmt }),
                  });
                  if (r.ok) {
                    setActiveCase((await r.json()).case);
                    setFactWho('');
                    setFactWhat('');
                    setFactWhen('');
                    setFactAmt('');
                  }
                }}
                className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800"
              >
                <input value={factWho} onChange={(e) => setFactWho(e.target.value)} placeholder="Who" className="px-2.5 py-1.5 text-xs border rounded bg-white dark:bg-[#071426] border-slate-300 dark:border-slate-700" />
                <input value={factWhen} onChange={(e) => setFactWhen(e.target.value)} placeholder="Date (YYYY-MM-DD)" className="px-2.5 py-1.5 text-xs border rounded bg-white dark:bg-[#071426] border-slate-300 dark:border-slate-700" />
                <input value={factWhat} onChange={(e) => setFactWhat(e.target.value)} placeholder="Verified fact" className="px-2.5 py-1.5 text-xs border rounded bg-white dark:bg-[#071426] border-slate-300 dark:border-slate-700" />
                <div className="flex gap-1">
                  <input value={factAmt} onChange={(e) => setFactAmt(e.target.value)} placeholder="KES" className="w-full px-2.5 py-1.5 text-xs border rounded bg-white dark:bg-[#071426] border-slate-300 dark:border-slate-700" />
                  <button type="submit" className="px-3 py-1.5 bg-[#0B2447] text-white text-xs rounded">Add</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TAB 6: HEARINGS */}
        {caseTab === 'hearings' && (
          <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5">
            <h3 className="text-sm font-semibold">Hearings &amp; Conflict Detection</h3>
            <div className="space-y-2.5">
              {activeCase.hearings.map((h) => (
                <div key={h.id} className="p-4 rounded border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold">{h.title}</div>
                    <div className="text-slate-500">
                      {new Date(h.scheduledAt).toLocaleString()} · {h.location} · Chair: {h.panelChair}
                    </div>
                  </div>
                  <span className="font-mono uppercase">{h.status}</span>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setActionErr('');
                const r = await apiFetch(`/api/cases/${activeCase.id}/hearings`, {
                  method: 'POST',
                  body: JSON.stringify({ title: hrgTitle, scheduledAt: hrgDate, location: hrgLocation }),
                });
                const d = await r.json();
                if (!r.ok) {
                  setActionErr(d.error || 'Could not schedule hearing.');
                  return;
                }
                setActiveCase(d.case);
                setActionMsg('Hearing scheduled and invitations logged.');
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800"
            >
              <input
                type="text"
                value={hrgTitle}
                onChange={(e) => setHrgTitle(e.target.value)}
                placeholder="Hearing title"
                className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              />
              <input
                type="datetime-local"
                value={hrgDate}
                onChange={(e) => setHrgDate(e.target.value)}
                className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              />
              <select
                value={hrgLocation}
                onChange={(e) => setHrgLocation(e.target.value)}
                className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              >
                <option>ACC Hearing Room 1, Nairobi</option>
                <option>ACC Hearing Room 2, Nairobi (Hybrid)</option>
                <option>Mombasa Regional Hearing Desk</option>
              </select>
              <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded">
                <Calendar className="w-3.5 h-3.5" />
                <span>Schedule Hearing</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 7: DECISION & TWO-STEP APPROVAL */}
        {caseTab === 'decision' && (
          <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Two-Step Determination &amp; Orders
                </h3>
                <p className="text-xs text-slate-500">
                  Step 1: Officer drafts determination · Step 2: Commissioner reviews, edits letter, and approves issuance.
                </p>
              </div>
              {activeCase.decision && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded text-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Determination PDF</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Finding</label>
                <select
                  value={decFinding}
                  onChange={(e) => setDecFinding(e.target.value as 'substantiated' | 'partly_substantiated' | 'unsubstantiated')}
                  className="w-full px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                >
                  <option value="substantiated">Substantiated</option>
                  <option value="partly_substantiated">Partly Substantiated</option>
                  <option value="unsubstantiated">Unsubstantiated (Dismissed)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Orders (semicolon-separated)</label>
                <input
                  type="text"
                  value={decOrders}
                  onChange={(e) => setDecOrders(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Reasons for Determination</label>
              <textarea
                rows={3}
                value={decReasons}
                onChange={(e) => setDecReasons(e.target.value)}
                placeholder="Record documentary basis, findings of fact, and statutory reasons..."
                className="w-full p-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Formal Decision Letter (Editable)</label>
              <textarea
                rows={6}
                value={decLetterText}
                onChange={(e) => setDecLetterText(e.target.value)}
                placeholder="Draft decision letter text (or generate from AI Panel)..."
                className="w-full p-3 font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  setActionErr('');
                  const r = await apiFetch(`/api/cases/${activeCase.id}/decision/draft`, {
                    method: 'POST',
                    body: JSON.stringify({
                      finding: decFinding,
                      orders: decOrders.split(';').map((s) => s.trim()).filter(Boolean),
                      reasons: decReasons || 'Based on documentary review and party submissions.',
                      letterText: decLetterText || decReasons,
                    }),
                  });
                  const d = await r.json();
                  if (!r.ok) {
                    setActionErr(d.error || 'Draft save failed.');
                    return;
                  }
                  setActiveCase(d.case);
                  setActionMsg('Draft determination saved. Ready for Commissioner approval.');
                }}
                className="px-4 py-2 border border-[#0B2447] text-[#0B2447] dark:text-[#C9A227] dark:border-[#C9A227] text-xs font-semibold rounded"
              >
                Save Draft Determination
              </button>

              {(user?.role === 'commissioner' || user?.role === 'admin') && activeCase.decision && (
                <button
                  type="button"
                  onClick={async () => {
                    setActionErr('');
                    const r = await apiFetch(`/api/cases/${activeCase.id}/decision/approve`, {
                      method: 'POST',
                      body: JSON.stringify({ letterText: decLetterText }),
                    });
                    const d = await r.json();
                    if (!r.ok) {
                      setActionErr(d.error || 'Approval failed.');
                      return;
                    }
                    setActiveCase(d.case);
                    setActionMsg('Determination formally approved and issued to both parties via SMS/portal.');
                    loadQueue();
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-emerald-700 text-white text-xs font-semibold rounded hover:bg-emerald-800"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Commissioner: Approve &amp; Issue Decision</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* TAB 8: AI PANEL & SIMILAR PRECEDENTS */}
        {caseTab === 'ai' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Case Summary + Citations */}
            <div className="lg:col-span-7 p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Neutral AI Case Summary &amp; Chronology
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    AI-generated, needs review · Every point cites [narrative] or [doc:&lt;id&gt;]
                  </p>
                </div>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={handleRunSummary}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#C9A227] text-[#0B2447] text-xs font-semibold rounded"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiBusy ? 'Generating...' : activeCase.summaryAi ? 'Regenerate Summary' : 'Generate Summary'}</span>
                </button>
              </div>

              {activeCase.summaryAi ? (
                <div className="space-y-4 text-xs">
                  <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                    {activeCase.summaryAi.summary}
                  </p>

                  <div>
                    <div className="font-semibold text-slate-600 dark:text-slate-400 mb-1">Allegations</div>
                    <ul className="space-y-1">
                      {activeCase.summaryAi.allegations.map((a, i) => (
                        <li key={i} className="flex justify-between gap-3">
                          <span>• {a.point}</span>
                          <span className="font-mono text-[#0B2447] dark:text-[#C9A227] shrink-0">{a.source}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {activeCase.summaryAi.chronology.length > 0 && (
                    <div>
                      <div className="font-semibold text-slate-600 dark:text-slate-400 mb-1">Dated Chronology</div>
                      <div className="space-y-1">
                        {activeCase.summaryAi.chronology.map((ch, i) => (
                          <div key={i} className="flex justify-between gap-2 border-b border-slate-100 dark:border-slate-800 py-1">
                            <span>
                              <strong className="font-mono">{ch.date}</strong> — {ch.event}
                            </span>
                            <span className="font-mono text-slate-500 shrink-0">{ch.source}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Human-in-the-loop Feedback */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                    <span className="text-slate-500 mr-1">Staff Review:</span>
                    <button
                      type="button"
                      onClick={() => handleAiFeedback('summary', 'accepted')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-emerald-300 text-emerald-700 rounded hover:bg-emerald-50"
                    >
                      <ThumbsUp className="w-3 h-3" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAiFeedback('summary', 'edited')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-amber-300 text-amber-700 rounded hover:bg-amber-50"
                    >
                      <Check className="w-3 h-3" />
                      <span>Edited</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAiFeedback('summary', 'rejected')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 rounded hover:bg-red-50"
                    >
                      <ThumbsDown className="w-3 h-3" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Click "Generate Summary" to run neutral AI synthesis.</p>
              )}

              {/* Letter Drafting Assistant */}
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Formal Letter Drafting Assistant (Draft for Human Review)
                </h4>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={letterTplType}
                    onChange={(e) => setLetterTplType(e.target.value)}
                    className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                  >
                    <option value="acknowledgement">Acknowledgement Letter</option>
                    <option value="info_request">Further Information Request</option>
                    <option value="advocate_notice">Statutory Notice to Advocate</option>
                    <option value="hearing_notice">Hearing Notice</option>
                    <option value="decision_letter">Commission Determination Letter</option>
                  </select>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={handleDraftLetter}
                    className="px-4 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded"
                  >
                    Draft Letter with AI
                  </button>
                </div>
                {draftedLetter && (
                  <textarea
                    rows={7}
                    value={draftedLetter}
                    onChange={(e) => setDraftedLetter(e.target.value)}
                    className="w-full p-3 font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#071426]"
                  />
                )}
              </div>
            </div>

            {/* Similar Closed Precedents */}
            <div className="lg:col-span-5 p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Similar Closed Precedent Cases
                </h3>
                <p className="text-[11px] text-slate-500">
                  For decision consistency only — outcomes are never auto-recommended.
                </p>
              </div>
              <div className="space-y-3">
                {similarCases.map((sc) => (
                  <div key={sc.caseId} className="p-3.5 rounded border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[#0B2447] dark:text-[#C9A227]">
                        {sc.reference}
                      </span>
                      <span className="font-mono text-slate-500">
                        {Math.round(sc.similarity * 100)}% sim · {sc.finding}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{sc.narrativeExcerpt}</p>
                    {similarExplanations[sc.caseId] ? (
                      <p className="p-2 rounded bg-slate-50 dark:bg-[#071426] text-[11px] text-slate-700 dark:text-slate-200">
                        {similarExplanations[sc.caseId]}
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleExplainSimilar(sc)}
                        className="text-[11px] font-medium text-[#0B2447] dark:text-[#C9A227] underline"
                      >
                        Generate 2-sentence neutral comparison
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== WORK QUEUE TABLE ====================
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
            Staff Case Management Queue
          </h1>
          <p className="text-xs text-slate-500">
            Signed in as <strong>{user?.name}</strong> ({user?.role.replace('_', ' ')}) · Press{' '}
            <kbd className="px-1.5 py-0.5 font-mono text-[11px] bg-slate-200 dark:bg-slate-800 rounded">Ctrl+K</kbd> for Command Search
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCmdOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-medium bg-white dark:bg-[#0D1E36]"
        >
          <Command className="w-3.5 h-3.5" />
          <span>Quick Jump (Ctrl+K)</span>
        </button>
      </div>

      {/* Queue Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['all', 'All Open & Closed'],
            ['intake', 'Intake Screening'],
            ['my', 'My Cases'],
            ['unassigned', 'Unassigned'],
            ['overdue', 'Overdue SLA'],
            ['awaiting_advocate', 'Awaiting Advocate'],
            ['awaiting_complainant', 'Awaiting Complainant'],
            ['hearings', 'Hearings Scheduled'],
          ] as [QueueTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setQueueTab(id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              queueTab === id
                ? 'bg-[#0B2447] text-white'
                : 'bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search reference (ACC-2026-000142), advocate, complainant, or county..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E36]"
          />
        </div>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E36]"
        >
          <option value="">All Priorities</option>
          <option value="High">High Risk (&ge; 45)</option>
          <option value="Medium">Medium Risk (20–44)</option>
          <option value="Low">Low Risk (&lt; 20)</option>
        </select>
      </div>

      {/* Queue Table */}
      <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading work queue...</div>
        ) : cases.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No cases match the selected filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#071426] border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Parties &amp; County</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Risk Priority</th>
                  <th className="px-4 py-3 font-medium">SLA</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Claim (KES)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cases.slice(0, 40).map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => openCase(c.id)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-[#0B2447] dark:text-[#C9A227] whitespace-nowrap">
                      {c.reference}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-white">{c.complainantName}</div>
                      <div className="text-slate-500">vs. {c.advocateName} · {c.county}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {CATEGORY_LABELS[c.category]?.en || c.category}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono">
                      <span
                        className={
                          c.priority === 'High'
                            ? 'text-red-700 dark:text-red-400 font-semibold'
                            : c.priority === 'Medium'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-600'
                        }
                      >
                        {c.priority} ({c.riskScore})
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{slaIndicator(c)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusLabel status={c.status} lang={lang} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {c.amountKes ? c.amountKes.toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Ctrl+K Command Palette Modal */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-24 px-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Type reference number or advocate name to jump..."
                className="flex-1 text-sm bg-transparent focus:outline-none"
              />
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {cases.slice(0, 8).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCmdOpen(false);
                    openCase(c.id);
                  }}
                  className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between text-xs"
                >
                  <span>
                    <strong className="font-mono">{c.reference}</strong> · {c.complainantName} vs. {c.advocateName}
                  </span>
                  <StatusLabel status={c.status} lang={lang} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
