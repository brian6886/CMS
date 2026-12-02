import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, FileText, Printer } from 'lucide-react';
import { StatusLabel } from '../components/ScalesLogo';
import { useApp } from '../context/AppContext';
import type { CaseRecord } from '../types/acc';

export const AdvocatePortal: React.FC = () => {
  const { apiFetch, user, lang } = useApp();
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [activeCase, setActiveCase] = useState<CaseRecord | null>(null);
  const [loading, setLoading] = useState(true);

  const [plea, setPlea] = useState<'admit' | 'deny' | 'partially_admit'>('partially_admit');
  const [respNarrative, setRespNarrative] = useState('');
  const [settlement, setSettlement] = useState('');
  const [evidenceTitle, setEvidenceTitle] = useState('');

  const [extDays, setExtDays] = useState(7);
  const [extReason, setExtReason] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');

  const loadNotices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/cases');
      const data = await res.json();
      const list = (data.cases || []) as CaseRecord[];
      setCases(list);
      if (list[0]) {
        const dRes = await apiFetch(`/api/cases/${list[0].id}`);
        const dData = await dRes.json();
        if (dRes.ok) setActiveCase(dData.case);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadNotices();
  }, [loadNotices]);

  const selectCase = async (id: string) => {
    const res = await apiFetch(`/api/cases/${id}`);
    const data = await res.json();
    if (res.ok) setActiveCase(data.case);
  };

  const submitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || respNarrative.trim().length < 15) return;
    const res = await apiFetch(`/api/cases/${activeCase.id}/advocate-response`, {
      method: 'POST',
      body: JSON.stringify({
        plea,
        narrative: respNarrative,
        proposedSettlement: settlement,
        evidenceTitle,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setActiveCase(data.case);
      setBannerMsg('Statutory written response submitted and logged for Commission review.');
      loadNotices();
    }
  };

  const requestExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || !extReason.trim()) return;
    const res = await apiFetch(`/api/cases/${activeCase.id}/extension-request`, {
      method: 'POST',
      body: JSON.stringify({ days: extDays, reason: extReason }),
    });
    const data = await res.json();
    if (res.ok) {
      setActiveCase(data.case);
      setExtReason('');
      setBannerMsg('Extension request submitted to Case Officer.');
    }
  };

  const downloadIcs = (title: string, scheduledAt: string, location: string) => {
    const dt = new Date(scheduledAt).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      `DTSTART:${dt}`,
      `SUMMARY:${title}`,
      `LOCATION:${location}`,
      'DESCRIPTION:ACC Justice Desk Statutory Hearing',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'acc_hearing.ics';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
            Advocate Respondent Portal
          </h1>
          <p className="text-xs text-slate-500">
            Verified Advocate: <strong>{user?.name}</strong> · Practising Certificate:{' '}
            <span className="font-mono text-[#0B2447] dark:text-[#C9A227]">{user?.advocatePcNumber || 'Verified'}</span>
          </p>
        </div>
        <div className="text-xs text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="w-4 h-4" />
          <span>LSK / Roll Register Verified</span>
        </div>
      </div>

      {loading ? (
        <div className="h-48 bg-slate-200/70 dark:bg-slate-800 animate-pulse rounded-lg" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Formal Notices &amp; Cases ({cases.length})
            </h2>
            {cases.map((c) => {
              const selected = activeCase?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectCase(c.id)}
                  className={`w-full text-left p-4 rounded-lg border space-y-1.5 transition-colors ${
                    selected
                      ? 'bg-[#0B2447] text-white border-[#0B2447]'
                      : 'bg-white dark:bg-[#0D1E36] border-slate-200 dark:border-slate-800 hover:border-[#0B2447]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold">{c.reference}</span>
                    <StatusLabel status={c.status} lang={lang} />
                  </div>
                  <div className="text-sm font-medium">Complainant: {c.complainantName}</div>
                  {c.dueAt && (
                    <div className={`text-[11px] font-mono ${selected ? 'text-[#E5C76B]' : 'text-amber-700 dark:text-amber-400'}`}>
                      Due: {new Date(c.dueAt).toLocaleDateString()}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8">
            {activeCase && (
              <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <div className="font-mono text-lg font-bold text-[#0B2447] dark:text-[#C9A227]">
                      {activeCase.reference}
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      Notice of Complaint — {activeCase.complainantName}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Permitted due-process view (internal staff notes &amp; risk scores are excluded).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded text-xs font-medium no-print"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Notice PDF</span>
                  </button>
                </div>

                {bannerMsg && (
                  <div className="p-3 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                    {bannerMsg}
                  </div>
                )}

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Complaint Particulars Served
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {activeCase.narrativeEn || activeCase.narrative}
                  </p>
                </div>

                {/* Permitted Shareable Documents */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Permitted Exhibits ({activeCase.documents.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeCase.documents.map((d) => (
                      <div key={d.id} className="p-3 rounded border border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs">
                        <FileText className="w-4 h-4 text-[#C9A227] shrink-0" />
                        <span className="truncate">{d.title}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Hearings */}
                {activeCase.hearings.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Scheduled Hearings
                    </h3>
                    {activeCase.hearings.map((h) => (
                      <div
                        key={h.id}
                        className="p-3.5 rounded border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{h.title}</div>
                          <div className="text-slate-500">
                            {new Date(h.scheduledAt).toLocaleString()} · {h.location}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadIcs(h.title, h.scheduledAt, h.location)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Add to Calendar (.ics)</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Structured Response Form */}
                {activeCase.advocateResponse ? (
                  <div className="p-4 rounded-md bg-slate-50 dark:bg-[#071426] border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Submitted Response (Plea: {activeCase.advocateResponse.plea})
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {activeCase.advocateResponse.narrative}
                    </p>
                  </div>
                ) : (
                  <form onSubmit={submitResponse} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Submit Formal Written Response
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium mb-1">Response Plea</label>
                        <select
                          value={plea}
                          onChange={(e) => setPlea(e.target.value as 'admit' | 'deny' | 'partially_admit')}
                          className="w-full px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                        >
                          <option value="admit">Admit Allegation</option>
                          <option value="partially_admit">Partially Admit / Clarify Accounting</option>
                          <option value="deny">Deny Allegation</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Supporting Exhibit Title (Optional)</label>
                        <input
                          type="text"
                          value={evidenceTitle}
                          onChange={(e) => setEvidenceTitle(e.target.value)}
                          placeholder="e.g. Certified Client Account Ledger"
                          className="w-full px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                        />
                      </div>
                    </div>
                    <textarea
                      rows={4}
                      required
                      value={respNarrative}
                      onChange={(e) => setRespNarrative(e.target.value)}
                      placeholder="Enter your detailed written explanation, ledger references, and chronology..."
                      className="w-full p-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                    />
                    <input
                      type="text"
                      value={settlement}
                      onChange={(e) => setSettlement(e.target.value)}
                      placeholder="Optional proposed settlement / remittance schedule..."
                      className="w-full px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-[#0B2447] text-white text-xs font-semibold rounded-md hover:bg-[#123262]"
                    >
                      Submit Formal Response
                    </button>
                  </form>
                )}

                {/* Request Extension */}
                {activeCase.status === 'advocate_notified' && (
                  <form onSubmit={requestExtension} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Request Statutory Response Extension</span>
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={extDays}
                        onChange={(e) => setExtDays(Number(e.target.value))}
                        className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                      >
                        <option value={7}>+7 Days</option>
                        <option value={14}>+14 Days</option>
                      </select>
                      <input
                        type="text"
                        value={extReason}
                        onChange={(e) => setExtReason(e.target.value)}
                        placeholder="State reason (e.g. awaiting archived bank statements)..."
                        className="flex-1 px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-xs font-medium rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Request Extension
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
