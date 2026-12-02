import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Play, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../context/AppContext';
import type { AuditLogEntry, SafeUser, SlaRule, SmsLogEntry } from '../types/acc';

type AdminTab = 'analytics' | 'audit' | 'sla' | 'register' | 'sms' | 'users';

export const AdminConsole: React.FC = () => {
  const { apiFetch, user } = useApp();
  const [tab, setTab] = useState<AdminTab>('analytics');

  const [aiStats, setAiStats] = useState({ accepted: 0, edited: 0, rejected: 0, pending: 0 });
  const [repeatAdvocates, setRepeatAdvocates] = useState<{ name: string; pcNumber: string; firm: string; count: number }[]>([]);
  const [slaRules, setSlaRules] = useState<SlaRule[]>([]);
  const [smsLogs, setSmsLogs] = useState<SmsLogEntry[]>([]);
  const [usersList, setUsersList] = useState<SafeUser[]>([]);
  const [totalCases, setTotalCases] = useState(0);
  const [overdueCount, setOverdueCount] = useState(0);

  // Audit chain
  const [auditEntries, setAuditEntries] = useState<AuditLogEntry[]>([]);
  const [chainStatus, setChainStatus] = useState<{
    valid: boolean;
    totalEntries: number;
    verifiedEntries: number;
    headHash: string | null;
  } | null>(null);

  // Benchmark
  const [benchmarkResult, setBenchmarkResult] = useState<{
    total: number;
    correct: number;
    accuracyPercent: number;
  } | null>(null);

  // CSV import
  const [csvText, setCsvText] = useState('Adv. Grace Wanjiru,P105/19022/21,Wanjiru & Co Advocates,Nyeri,grace@law.ke,+254722111222');
  const [statusMsg, setStatusMsg] = useState('');

  const loadData = useCallback(async () => {
    const [ovRes, audRes] = await Promise.all([
      apiFetch('/api/admin/overview'),
      apiFetch('/api/admin/audit'),
    ]);
    if (ovRes.ok) {
      const d = await ovRes.json();
      setAiStats(d.aiStats);
      setRepeatAdvocates(d.repeatAdvocates || []);
      setSlaRules(d.slaRules || []);
      setSmsLogs(d.smsLogs || []);
      setUsersList(d.users || []);
      setTotalCases(d.totalCases || 0);
      setOverdueCount(d.overdueCount || 0);
    }
    if (audRes.ok) {
      const a = await audRes.json();
      setAuditEntries(a.entries || []);
      setChainStatus(a.verification || null);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const verifyChainNow = async () => {
    const res = await apiFetch('/api/admin/audit/verify', { method: 'POST' });
    if (res.ok) {
      const d = await res.json();
      setChainStatus(d.verification);
      setStatusMsg('Cryptographic SHA-256 chain verification completed.');
    }
  };

  const runBenchmark = async () => {
    const res = await apiFetch('/api/admin/evaluate-ai', { method: 'POST' });
    if (res.ok) {
      const d = await res.json();
      setBenchmarkResult(d.evaluation);
    }
  };

  const saveSla = async () => {
    const res = await apiFetch('/api/admin/sla', {
      method: 'PUT',
      body: JSON.stringify({ slaRules }),
    });
    if (res.ok) setStatusMsg('SLA statutory timelines updated and audited.');
  };

  const importAdvocatesCsv = async () => {
    const res = await apiFetch('/api/admin/advocates/import', {
      method: 'POST',
      body: JSON.stringify({ csv: csvText }),
    });
    const d = await res.json();
    if (res.ok) setStatusMsg(`Imported ${d.imported} advocates. Register total: ${d.total}.`);
  };

  const resetDemo = async () => {
    const res = await apiFetch('/api/admin/reset-demo', { method: 'POST' });
    if (res.ok) {
      setStatusMsg('Synthetic dataset reset to pristine hackathon demo state.');
      loadData();
    }
  };

  const aiChartData = [
    { name: 'Accepted', count: aiStats.accepted },
    { name: 'Edited', count: aiStats.edited },
    { name: 'Rejected', count: aiStats.rejected },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
            Admin &amp; Audit Governance Console
          </h1>
          <p className="text-xs text-slate-500">
            Signed in as {user?.name} ({user?.role}) · Cryptographic audit integrity &amp; AI accuracy monitoring
          </p>
        </div>
        {user?.role === 'admin' && (
          <button
            type="button"
            onClick={resetDemo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Demo Dataset</span>
          </button>
        )}
      </div>

      {statusMsg && (
        <div className="p-3 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto">
        {(
          [
            ['analytics', 'Analytics & AI Accuracy'],
            ['audit', 'Hash-Chained Audit Log'],
            ['sla', 'SLA Rules'],
            ['register', 'Advocate CSV Import'],
            ['sms', 'SMS Outbox'],
            ['users', 'Users & Roles'],
          ] as [AdminTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              tab === id
                ? 'bg-[#0B2447] text-white'
                : 'bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ANALYTICS & AI ACCURACY */}
      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-xs text-slate-500">Total Cases</div>
              <div className="font-mono text-2xl font-bold mt-1 tabular-nums">{totalCases}</div>
            </div>
            <div className="p-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-xs text-slate-500">SLA Breaches</div>
              <div className="font-mono text-2xl font-bold text-red-700 dark:text-red-400 mt-1 tabular-nums">
                {overdueCount}
              </div>
            </div>
            <div className="p-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-xs text-slate-500">Repeat Advocates (&ge;3)</div>
              <div className="font-mono text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
                {repeatAdvocates.length}
              </div>
            </div>
            <div className="p-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-xs text-slate-500">AI Acceptance Rate</div>
              <div className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                {Math.round(
                  ((aiStats.accepted + aiStats.edited) /
                    Math.max(1, aiStats.accepted + aiStats.edited + aiStats.rejected)) *
                    100
                )}
                %
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">AI Accepted vs Edited vs Rejected</h2>
                <button
                  type="button"
                  onClick={runBenchmark}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B2447] text-white text-xs font-semibold rounded"
                >
                  <Play className="w-3.5 h-3.5 text-[#C9A227]" />
                  <span>Run 50-Case AI Benchmark</span>
                </button>
              </div>

              {benchmarkResult && (
                <div className="p-3 rounded bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs">
                  <strong>Benchmark Evaluation:</strong> {benchmarkResult.correct} / {benchmarkResult.total} correct (
                  <span className="font-mono font-bold">{benchmarkResult.accuracyPercent}%</span> category accuracy across EN/SW/Sheng)
                </div>
              )}

              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={aiChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0B2447" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
              <h2 className="text-sm font-semibold">Repeat-Advocate Supervisory Watchlist (12 Months)</h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {repeatAdvocates.map((adv) => (
                  <div key={adv.pcNumber} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">{adv.name}</div>
                      <div className="text-slate-500 font-mono">{adv.pcNumber} · {adv.firm}</div>
                    </div>
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                      {adv.count} complaints
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* HASH-CHAINED AUDIT LOG */}
      {tab === 'audit' && (
        <div className="space-y-4">
          <div className="p-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {chainStatus?.valid ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                ) : (
                  <ShieldCheck className="w-5 h-5 text-red-600" />
                )}
                <span>
                  Audit Chain Integrity: {chainStatus?.valid ? 'VERIFIED INTACT' : 'BROKEN'} (
                  {chainStatus?.verifiedEntries} / {chainStatus?.totalEntries} records)
                </span>
              </div>
              {chainStatus?.headHash && (
                <div className="font-mono text-[11px] text-slate-500 break-all">
                  Head SHA-256: {chainStatus.headHash}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={verifyChainNow}
              className="px-4 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded"
            >
              Verify Hash Chain Now
            </button>
          </div>

          <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#071426] border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Seq</th>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Summary</th>
                  <th className="px-4 py-2.5">SHA-256 Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditEntries.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5 font-mono">#{e.seq}</td>
                    <td className="px-4 py-2.5 font-mono whitespace-nowrap">{new Date(e.timestamp).toLocaleString()}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{e.actorName} ({e.actorRole})</td>
                    <td className="px-4 py-2.5 font-mono">{e.action}</td>
                    <td className="px-4 py-2.5">{e.summary}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{e.hash.slice(0, 14)}...</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SLA RULES */}
      {tab === 'sla' && (
        <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-4 max-w-2xl">
          <h2 className="text-sm font-semibold">Statutory SLA Thresholds (Days)</h2>
          {slaRules.map((r, idx) => (
            <div key={r.stage} className="flex items-center justify-between gap-4 text-xs border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <div className="font-medium">{r.label}</div>
                <div className="text-slate-500 font-mono">Escalates to: {r.escalateTo}</div>
              </div>
              <input
                type="number"
                min={1}
                max={90}
                value={r.days}
                onChange={(e) =>
                  setSlaRules((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, days: Number(e.target.value) } : item))
                  )
                }
                className="w-20 font-mono px-2.5 py-1.5 border rounded bg-white dark:bg-[#071426] border-slate-300 dark:border-slate-700"
              />
            </div>
          ))}
          {user?.role === 'admin' && (
            <button onClick={saveSla} className="px-4 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded">
              Save SLA Rules
            </button>
          )}
        </div>
      )}

      {/* ADVOCATE REGISTER IMPORT */}
      {tab === 'register' && (
        <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-4 max-w-3xl">
          <h2 className="text-sm font-semibold">Import Advocates into Register (CSV)</h2>
          <p className="text-xs text-slate-500">Format: Name, PC Number, Firm, County, Email, Phone</p>
          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3 font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
          />
          <button
            type="button"
            onClick={importAdvocatesCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B2447] text-white text-xs font-semibold rounded"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV Rows</span>
          </button>
        </div>
      )}

      {/* SMS OUTBOX */}
      {tab === 'sms' && (
        <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
          {smsLogs.map((s) => (
            <div key={s.id} className="p-4 text-xs flex flex-wrap justify-between gap-2">
              <div>
                <div className="font-mono font-semibold">{s.toPhone} · {s.recipientName}</div>
                <p className="text-slate-700 dark:text-slate-300 mt-1">{s.message}</p>
              </div>
              <span className="font-mono text-slate-400">{new Date(s.sentAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}

      {/* USERS & ROLES */}
      {tab === 'users' && (
        <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#071426] border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Phone</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {usersList.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-2.5 font-medium">{u.name}</td>
                  <td className="px-4 py-2.5 font-mono">{u.email}</td>
                  <td className="px-4 py-2.5 font-mono">{u.role}</td>
                  <td className="px-4 py-2.5 font-mono">{u.phone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
