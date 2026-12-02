import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, FileCheck, HelpCircle, XCircle } from 'lucide-react';
import { STATUS_LABELS, type Lang } from '../i18n/translations';

export const ScalesLogo: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="2" y="2" width="32" height="32" rx="6" fill="#0B2447" />
    <path d="M18 7V27" stroke="#C9A227" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M12 27H24" stroke="#C9A227" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M9 12H27" stroke="#F8F7F4" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M9 12L6.5 19H11.5L9 12Z" stroke="#C9A227" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M27 12L24.5 19H29.5L27 12Z" stroke="#C9A227" strokeWidth="1.4" strokeLinejoin="round" />
    <circle cx="18" cy="12" r="1.8" fill="#C9A227" />
  </svg>
);

export const StatusLabel: React.FC<{ status: string; lang: Lang }> = ({ status, lang }) => {
  const cfg = STATUS_LABELS[status] || { en: status, sw: status, tone: 'slate' as const };
  const label = lang === 'sw' ? cfg.sw : cfg.en;

  const toneClasses: Record<string, string> = {
    blue: 'text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800',
    amber: 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
    red: 'text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800',
    green: 'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
    slate: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700',
  };

  const Icon =
    cfg.tone === 'green'
      ? CheckCircle2
      : cfg.tone === 'red'
      ? AlertCircle
      : cfg.tone === 'amber'
      ? Clock
      : cfg.tone === 'blue'
      ? FileCheck
      : XCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap shrink-0 ${toneClasses[cfg.tone]}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};

export const LegalTooltip: React.FC<{ term: string; explanation: string }> = ({ term, explanation }) => {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex items-center gap-1">
      <span className="underline decoration-dotted decoration-slate-400 underline-offset-4">{term}</span>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setTimeout(() => setOpen(false), 180)}
        aria-label={`Explain legal term: ${term}`}
        className="text-slate-500 hover:text-[#0B2447] dark:hover:text-[#C9A227] focus-visible:outline-2 focus-visible:outline-[#C9A227] rounded"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-0 mb-2 w-64 p-3 text-xs leading-relaxed bg-[#0B2447] text-white rounded-md shadow-lg z-40 border border-[#C9A227]/40"
        >
          {explanation}
        </span>
      )}
    </span>
  );
};
