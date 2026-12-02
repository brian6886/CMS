import React, { useCallback, useEffect, useState } from 'react';
import { FileText, MessageSquare, Plus, Send, ShieldAlert } from 'lucide-react';
import { StatusLabel } from '../components/ScalesLogo';
import { useApp } from '../context/AppContext';
import { CATEGORY_LABELS } from '../i18n/translations';
import type { CaseRecord } from '../types/acc';

export const ComplainantPortal: React.FC = () => {
  const { apiFetch, user, lang, setRoute, selectedCaseId, setSelectedCaseId } = useApp();
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [activeCase, setActiveCase] = useState<CaseRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [replyText, setReplyText] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [appealReason, setAppealReason] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const loadCases = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/cases');
      const data = await res.json();
      const list = (data.cases || []) as CaseRecord[];
      setCases(list);
      const targetId = selectedCaseId || list[0]?.id;
      if (targetId) {
        const detailRes = await apiFetch(`/api/cases/${targetId}`);
        const detailData = await detailRes.json();
        if (detailRes.ok) setActiveCase(detailData.case);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, selectedCaseId]);

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  const selectCase = async (id: string) => {
    setSelectedCaseId(id);
    const res = await apiFetch(`/api/cases/${id}`);
    const data = await res.json();
    if (res.ok) setActiveCase(data.case);
  };

  const submitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || (!replyText.trim() && !docTitle.trim())) return;
    const res = await apiFetch(`/api/cases/${activeCase.id}/complainant-reply`, {
      method: 'POST',
      body: JSON.stringify({ message: replyText, documentTitle: docTitle }),
    });
    const data = await res.json();
    if (res.ok) {
      setActiveCase(data.case);
      setReplyText('');
      setDocTitle('');
      setFeedbackMsg('Your submission has been recorded and routed to the officer.');
      loadCases();
    }
  };

  const submitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || appealReason.trim().length < 10) return;
    const res = await apiFetch(`/api/cases/${activeCase.id}/appeal`, {
      method: 'POST',
      body: JSON.stringify({ reason: appealReason }),
    });
    const data = await res.json();
    if (res.ok) {
      setActiveCase(data.case);
      setAppealReason('');
      setFeedbackMsg('Appeal / Review request lodged with the Commission.');
      loadCases();
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
            {lang === 'sw' ? 'Lango la Mlalamishi' : 'Complainant Portal'}
          </h1>
          <p className="text-xs text-slate-500">
            Signed in as {user?.name} · Private citizen view (only your own complaints are visible)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRoute('wizard')}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0B2447] text-white text-xs font-semibold rounded-md hover:bg-[#123262]"
        >
          <Plus className="w-4 h-4 text-[#C9A227]" />
          <span>{lang === 'sw' ? 'Wasilisha Malalamiko Mapya' : 'File New Complaint'}</span>
        </button>
      </div>

      {loading ? (
        <div className="h-48 bg-slate-200/70 dark:bg-slate-800 animate-pulse rounded-lg" />
      ) : cases.length === 0 ? (
        <div className="p-10 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            You have not filed any complaints yet.
          </p>
          <button
            type="button"
            onClick={() => setRoute('wizard')}
            className="px-4 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded-md"
          >
            Start Smart Complaint Wizard
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: My Complaints List */}
          <div className="lg:col-span-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              My Complaints ({cases.length})
            </h2>
            <div className="space-y-2.5">
              {cases.map((c) => {
                const selected = activeCase?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectCase(c.id)}
                    className={`w-full text-left p-4 rounded-lg border transition-colors space-y-2 ${
                      selected
                        ? 'bg-[#0B2447] text-white border-[#0B2447]'
                        : 'bg-white dark:bg-[#0D1E36] border-slate-200 dark:border-slate-800 hover:border-[#0B2447]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold">{c.reference}</span>
                      <StatusLabel status={c.status} lang={lang} />
                    </div>
                    <div className={`text-sm font-medium ${selected ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                      {c.advocateName}
                    </div>
                    <div className={`text-xs ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                      {CATEGORY_LABELS[c.category]?.[lang]} · {c.county}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Case Detail */}
          <div className="lg:col-span-8">
            {activeCase && (
              <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <div className="font-mono text-lg font-bold text-[#0B2447] dark:text-[#C9A227]">
                      {activeCase.reference}
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                      Respondent: {activeCase.advocateName} ({activeCase.advocateFirm})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Filed {new Date(activeCase.createdAt).toLocaleDateString()} ·{' '}
                      {activeCase.amountKes ? `Claimed: KES ${activeCase.amountKes.toLocaleString()}` : 'Non-monetary'}
                    </p>
                  </div>
                  <StatusLabel status={activeCase.status} lang={lang} />
                </div>

                {feedbackMsg && (
                  <div className="p-3 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                    {feedbackMsg}
                  </div>
                )}

                {activeCase.status === 'info_requested' && (
                  <div className="p-4 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-red-800 dark:text-red-300">
                      <ShieldAlert className="w-4 h-4" />
                      <span>Action Required: Intake Officer requested additional information</span>
                    </div>
                    <p className="text-xs text-red-700 dark:text-red-200">
                      Please submit your clarification or supporting document title below to resume review.
                    </p>
                  </div>
                )}

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Your Statement
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {activeCase.narrative}
                  </p>
                </div>

                {activeCase.decision && activeCase.decision.status === 'issued' && (
                  <div className="p-4 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                    <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 uppercase">
                      Commission Determination Issued ({activeCase.decision.finding.replace('_', ' ')})
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                      {activeCase.decision.letterText}
                    </p>
                  </div>
                )}

                {/* Visible Timeline */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Case Milestone Timeline
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                    {activeCase.events.map((ev) => (
                      <div key={ev.id} className="p-3 flex items-start justify-between gap-4 text-xs">
                        <div>
                          <div className="font-medium text-slate-800 dark:text-slate-100">{ev.summary}</div>
                          <div className="text-slate-500 mt-0.5">{ev.actorName}</div>
                        </div>
                        <span className="font-mono text-slate-400 shrink-0">
                          {new Date(ev.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Documents */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Uploaded Evidence ({activeCase.documents.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeCase.documents.map((d) => (
                      <div
                        key={d.id}
                        className="p-3 rounded border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-xs"
                      >
                        <FileText className="w-4 h-4 text-[#C9A227] shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium truncate">{d.title}</div>
                          <div className="text-slate-500 font-mono">{d.fileName}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Reply / Upload Additional Evidence */}
                <form onSubmit={submitReply} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Send Message or Follow-Up Evidence to Commission</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a message to your Case Officer..."
                      className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                    />
                    <input
                      type="text"
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder="Optional supporting doc title (e.g. RTGS Slip)"
                      className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded hover:bg-[#123262]"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit Update</span>
                  </button>
                </form>

                {['decision_issued', 'closed', 'rejected'].includes(activeCase.status) && (
                  <form onSubmit={submitAppeal} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Request Review / Lodge Appeal (within 30-day window)
                    </h3>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={appealReason}
                        onChange={(e) => setAppealReason(e.target.value)}
                        placeholder="State grounds for review or appeal..."
                        className="flex-1 px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Lodge Appeal
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
