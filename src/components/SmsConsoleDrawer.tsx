import React, { useEffect, useState } from 'react';
import { RefreshCw, Smartphone, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { SmsLogEntry } from '../types/acc';

export const SmsConsoleDrawer: React.FC = () => {
  const { smsDrawerOpen, setSmsDrawerOpen } = useApp();
  const [logs, setLogs] = useState<SmsLogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/demo/sms-outbox');
      const data = await res.json();
      setLogs(data.smsLogs || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (smsDrawerOpen) fetchLogs();
  }, [smsDrawerOpen]);

  if (!smsDrawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 no-print">
      <div className="w-full max-w-md bg-white dark:bg-[#0D1E36] h-full shadow-2xl border-l border-slate-200 dark:border-slate-700 flex flex-col">
        <div className="px-5 py-4 bg-[#0B2447] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-[#C9A227]" />
            <div>
              <h3 className="text-sm font-semibold">Africa’s Talking SMS Console (Demo)</h3>
              <p className="text-xs text-slate-300">Live simulated citizen & OTP SMS outbox</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={fetchLogs}
              aria-label="Refresh SMS outbox"
              className="p-2 text-slate-300 hover:text-white rounded"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setSmsDrawerOpen(false)}
              aria-label="Close SMS Console"
              className="p-2 text-slate-300 hover:text-white rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8F7F4] dark:bg-[#071426]">
          {logs.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">No SMS dispatches recorded yet.</p>
          ) : (
            logs.map((sms) => (
              <div
                key={sms.id}
                className="p-3.5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-700 rounded-md space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">{sms.toPhone} · {sms.recipientName}</span>
                  <span className="font-mono">{new Date(sms.sentAt).toLocaleTimeString()}</span>
                </div>
                {sms.caseReference && (
                  <div className="text-[11px] font-mono text-[#0B2447] dark:text-[#C9A227]">
                    Ref: {sms.caseReference}
                  </div>
                )}
                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">{sms.message}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
