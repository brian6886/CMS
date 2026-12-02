import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Scale,
  Search,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusLabel } from '../components/ScalesLogo';
import { useApp } from '../context/AppContext';
import { CATEGORY_LABELS, UI_COPY } from '../i18n/translations';
import type { KbPassage } from '../types/acc';

interface TransparencyData {
  totalComplaints: number;
  closedComplaints: number;
  avgResolutionDays: number;
  smallCountThreshold: number;
  byCategory: { name: string; count: number; suppressed: boolean }[];
  byCounty: { name: string; count: number; suppressed: boolean }[];
  byOutcome: { name: string; count: number; suppressed: boolean }[];
  monthly: { month: string; count: number; suppressed: boolean }[];
}

const CHART_COLORS = ['#0B2447', '#C9A227', '#1E40AF', '#15803D', '#B45309', '#475569'];

export const PublicPortal: React.FC = () => {
  const { route, setRoute, lang, setSmsDrawerOpen, user } = useApp();
  const copy = UI_COPY[lang];

  // Transparency state
  const [stats, setStats] = useState<TransparencyData | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  // Track case state
  const [trackRef, setTrackRef] = useState('ACC-2026-000142');
  const [otpRequestedMsg, setOtpRequestedMsg] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [trackError, setTrackError] = useState('');
  const [trackedCase, setTrackedCase] = useState<{
    reference: string;
    category: string;
    status: string;
    county: string;
    createdAt: string;
    updatedAt: string;
    dueAt: string | null;
    events: { id: string; timestamp: string; summary: string }[];
  } | null>(null);

  // Knowledge Centre state
  const [kbPassages, setKbPassages] = useState<KbPassage[]>([]);
  const [kbQuery, setKbQuery] = useState('');

  // Eligibility checker state
  const [eligStep, setEligStep] = useState(0);
  const [eligAnswers, setEligAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    if (route === 'transparency' || route === 'home') {
      setStatsLoading(true);
      fetch('/api/public/transparency')
        .then((r) => r.json())
        .then((d) => setStats(d))
        .catch(() => null)
        .finally(() => setStatsLoading(false));
    }
    if (route === 'knowledge') {
      fetch('/api/public/kb')
        .then((r) => r.json())
        .then((d) => setKbPassages(d.passages || []))
        .catch(() => null);
    }
  }, [route]);

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackedCase(null);
    const res = await fetch('/api/public/track/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference: trackRef }),
    });
    const data = await res.json();
    if (!res.ok) {
      setTrackError(data.error || 'Could not request verification code.');
      return;
    }
    setOtpRequestedMsg(data.message);
    if (data.demoCodeForTesting) {
      setDemoOtpHint(`Demo SMS Outbox Code: ${data.demoCodeForTesting}`);
    } else {
      setDemoOtpHint('');
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    const res = await fetch('/api/public/track/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference: trackRef, otp: otpInput }),
    });
    const data = await res.json();
    if (!res.ok) {
      setTrackError(data.error || 'Verification failed.');
      return;
    }
    setTrackedCase(data.caseSummary);
  };

  const downloadTransparencyCsv = () => {
    if (!stats) return;
    const rows = [
      ['Dimension', 'Label', 'Count', 'SuppressedBelow5'],
      ...stats.byCategory.map((c) => ['Category', c.name, String(c.count), String(c.suppressed)]),
      ...stats.byCounty.map((c) => ['County', c.name, String(c.count), String(c.suppressed)]),
      ...stats.byOutcome.map((c) => ['Outcome', c.name, String(c.count), String(c.suppressed)]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `acc_transparency_stats_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startWizard = () => {
    if (!user) {
      setRoute('wizard');
    } else {
      setRoute('wizard');
    }
  };

  // ==================== HOME VIEW ====================
  if (route === 'home') {
    return (
      <div className="space-y-16 pb-16">
        {/* Hero Split Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 lg:pt-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#0B2447] dark:text-[#C9A227]">
                {copy.heroKicker}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-white leading-[1.12] [text-wrap:balance]">
                {copy.heroTitle}
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                {copy.heroSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={startWizard}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-[#0B2447] hover:bg-[#123262] text-white text-sm font-semibold rounded-md transition-colors whitespace-nowrap"
                >
                  <span>{copy.heroPrimaryCta}</span>
                  <ArrowRight className="w-4 h-4 text-[#C9A227]" />
                </button>
                <button
                  type="button"
                  onClick={() => setRoute('eligibility')}
                  className="inline-flex items-center gap-2 px-5 py-3.5 bg-white dark:bg-[#0D1E36] text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:border-[#0B2447] text-sm font-medium rounded-md transition-colors whitespace-nowrap"
                >
                  <span>{copy.heroSecondaryCta}</span>
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>English &amp; Kiswahili</span>
                <span aria-hidden="true">·</span>
                <span>Kenya Data Protection Act 2019 Aligned</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setRoute('model_card')}
                  className="underline underline-offset-4 hover:text-[#0B2447] dark:hover:text-[#C9A227]"
                >
                  {lang === 'sw' ? 'Kanuni za AI (Model Card)' : 'AI Safeguards & Model Card'}
                </button>
              </div>
            </div>

            {/* Institutional Case Lifecycle Panel */}
            <div className="lg:col-span-5 bg-[#0B2447] text-white rounded-lg p-6 sm:p-8 flex flex-col justify-between border border-[#C9A227]/30">
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/15 pb-4">
                  <div>
                    <div className="text-xs text-[#E5C76B] font-medium">
                      {copy.marySpotlightKicker}
                    </div>
                    <div className="font-mono text-sm text-white mt-0.5">ACC-2026-000142</div>
                  </div>
                  <StatusLabel status="intake_review" lang={lang} />
                </div>

                <h2 className="font-display text-xl font-medium text-white leading-snug">
                  {copy.marySpotlightTitle}
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {copy.marySpotlightText}
                </p>

                <div className="border-t border-white/15 pt-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">AI Category Suggestion</span>
                    <span className="font-mono text-[#E5C76B]">client_funds · 96% conf.</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">Explainable Risk Score</span>
                    <span className="font-mono text-white">100 / 100 · High Priority</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">Pattern Alert</span>
                    <span className="font-mono text-amber-300">3+ complaints (12m)</span>
                  </div>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-white/15 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setRoute('login')}
                  className="text-xs font-semibold text-[#E5C76B] hover:underline inline-flex items-center gap-1.5"
                >
                  <span>{lang === 'sw' ? 'Jaribu mfumo kama Afisa au Mlalamishi' : 'Try Live Demo Roles'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRoute('track')}
                  className="text-xs text-slate-300 hover:text-white underline underline-offset-4"
                >
                  {lang === 'sw' ? 'Fuatilia kwa OTP' : 'Track via OTP'}
                </button>
              </div>
            </div>
          </div>

          {/* 4-Column Accountability KPI Strip directly below hero */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1E36] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'sw' ? 'Kesi za Mfano (Dataset)' : 'Synthetic Case Records'}
              </div>
              <div className="font-mono text-2xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
                {stats ? stats.totalComplaints : 150}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'sw' ? 'Muda wa Uchambuzi' : 'Intake Screening SLA'}
              </div>
              <div className="font-mono text-2xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
                3 Days
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'sw' ? 'Muda wa Majibu ya Wakili' : 'Advocate Response Window'}
              </div>
              <div className="font-mono text-2xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
                14 Days
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'sw' ? 'Gharama kwa Mwananchi' : 'Citizen Filing Fee'}
              </div>
              <div className="font-mono text-2xl font-semibold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                KES 0
              </div>
            </div>
          </div>
        </section>

        {/* 6-Step Constitutional Process */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
                {copy.howItWorksTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                {copy.aiPrincipleBanner}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('transparency')}
              className="text-sm font-medium text-[#0B2447] dark:text-[#C9A227] hover:underline whitespace-nowrap shrink-0"
            >
              {lang === 'sw' ? 'Tazama Takwimu za Umma →' : 'View Public Transparency Data →'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {copy.howItWorksSteps.map((s) => (
              <div
                key={s.step}
                className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-2.5"
              >
                <div className="font-mono text-xs font-semibold text-[#9A7412] dark:text-[#C9A227]">
                  {s.step}.
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">{s.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Governance & Safeguards Strip */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Scale className="w-4 h-4 text-[#C9A227]" />
                <span>{lang === 'sw' ? 'Haki kwa Pande Zote' : 'Procedural Fairness'}</span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {lang === 'sw'
                  ? 'Wakili hupokea ilani rasmi, nyaraka zilizoidhinishwa, na haki ya kujitetea kabla ya uamuzi.'
                  : 'Respondent advocates receive statutory notice, permitted exhibits, and an auditable response window before any finding.'}
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <ShieldCheck className="w-4 h-4 text-[#C9A227]" />
                <span>{lang === 'sw' ? 'Kumbukumbu Isiyobadilishwa' : 'Hash-Chained Audit Log'}</span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {lang === 'sw'
                  ? 'Kila mabadiliko ya hali ya kesi huunganishwa kwa SHA-256 na kuthibitishwa na Wakaguzi.'
                  : 'Every status change, view, and determination is cryptographically linked in an append-only SHA-256 chain.'}
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Lock className="w-4 h-4 text-[#C9A227]" />
                <span>{lang === 'sw' ? 'Sheria ya Ulinzi wa Data 2019' : 'Kenya DPA 2019 Privacy'}</span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {lang === 'sw'
                  ? 'Nambari za siri hufichwa kabla ya uchambuzi wa AI na takwimu chini ya 5 hufichwa.'
                  : 'Personal identifiers are redacted before AI analysis, National IDs are encrypted at rest, and small counts (<5) are suppressed.'}
              </p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ==================== ELIGIBILITY CHECKER ====================
  if (route === 'eligibility') {
    const questions = [
      {
        id: 'isAdvocate',
        q: lang === 'sw'
          ? '1. Je, malalamiko yako yanamhusu Wakili aliyesajiliwa nchini Kenya?'
          : '1. Is your complaint about an Advocate admitted to practice law in Kenya?',
        opts: [
          { val: 'yes', label: lang === 'sw' ? 'Ndiyo, ni wakili au kampuni ya mawakili' : 'Yes, a Kenyan advocate or law firm' },
          { val: 'no_judge', label: lang === 'sw' ? 'Hapana, ni hakimu au jaji wa mahakama' : 'No, it is about a Magistrate or Judge' },
          { val: 'no_broker', label: lang === 'sw' ? 'Hapana, ni dalali au mtu asiye wakili' : 'No, it is a land broker / non-lawyer' },
        ],
      },
      {
        id: 'issue',
        q: lang === 'sw'
          ? '2. Ni tatizo lipi kuu lililotokea?'
          : '2. Which best describes the main concern?',
        opts: [
          { val: 'funds_conduct', label: lang === 'sw' ? 'Fedha za mteja zimezuiliwa, ucheleweshaji, uzembe, au utovu wa nidhamu' : 'Withheld client funds, delay, negligence, abandonment, or misconduct' },
          { val: 'fees', label: lang === 'sw' ? 'Mzozo kuhusu ada kubwa za uwakilishi pekee' : 'Dispute solely over legal fees / bill of costs' },
          { val: 'judgment', label: lang === 'sw' ? 'Sikubaliani na uamuzi wa mahakama katika kesi yangu' : 'I disagree with the Judge’s ruling in my court case' },
        ],
      },
      {
        id: 'writtenDemand',
        q: lang === 'sw'
          ? '3. Je, umejaribu kuwasiliana na wakili au una nyaraka za kuthibitisha?'
          : '3. Do you have any records (receipts, M-Pesa messages, letters, or court case numbers)?',
        opts: [
          { val: 'yes', label: lang === 'sw' ? 'Ndiyo, nina baadhi ya nyaraka au ujumbe' : 'Yes, I have some documents or payment traces' },
          { val: 'partial', label: lang === 'sw' ? 'Bado natafuta nyaraka lakini nina maelezo' : 'I am still gathering documents, I have the facts' },
        ],
      },
    ];

    const done = eligStep >= questions.length;
    const disqualifiedReason =
      eligAnswers.isAdvocate === 'no_judge'
        ? lang === 'sw'
          ? 'Malalamiko dhidi ya Majaji au Mahakimu hushughulikiwa na Tume ya Huduma za Mahakama (JSC), si ACC.'
          : 'Complaints concerning Judges or Magistrates fall under the Judicial Service Commission (JSC), not the ACC.'
        : eligAnswers.isAdvocate === 'no_broker'
        ? lang === 'sw'
          ? 'Watu wasio mawakili waliosajiliwa wanapaswa kuripotiwa kwa Polisi (DCI) au Chama cha Wanasheria (LSK) kwa uchunguzi wa uwakilishi haramu.'
          : 'Unlicensed individuals masquerading as advocates should be reported to the Directorate of Criminal Investigations (DCI) and the Law Society of Kenya (LSK).'
        : eligAnswers.issue === 'judgment'
        ? lang === 'sw'
          ? 'ACC haiwezi kubatilisha uamuzi wa mahakama. Utahitaji kukata rufaa au kuomba mapitio mahakamani.'
          : 'The ACC cannot overturn a court judgment. You must pursue a formal court appeal or review.'
        : null;

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white">
            {copy.eligibilityTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{copy.eligibilitySubtitle}</p>
        </div>

        <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 space-y-6">
          {!done && !disqualifiedReason ? (
            <>
              <div className="text-xs font-mono text-slate-500">
                Step {eligStep + 1} of {questions.length}
              </div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {questions[eligStep].q}
              </h2>
              <div className="space-y-3">
                {questions[eligStep].opts.map((o) => (
                  <button
                    key={o.val}
                    type="button"
                    onClick={() => {
                      setEligAnswers((prev) => ({ ...prev, [questions[eligStep].id]: o.val }));
                      setEligStep((s) => s + 1);
                    }}
                    className="w-full text-left p-4 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#0B2447] dark:hover:border-[#C9A227] hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </>
          ) : disqualifiedReason ? (
            <div className="space-y-4">
              <div className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                {lang === 'sw' ? 'Mwongozo wa Mamlaka Nyingine' : 'Referral Guidance Outside ACC Mandate'}
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{disqualifiedReason}</p>
              <button
                type="button"
                onClick={() => {
                  setEligStep(0);
                  setEligAnswers({});
                }}
                className="px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {lang === 'sw' ? 'Anza Tena' : 'Check Another Situation'}
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="w-5 h-5" />
                <span>
                  {lang === 'sw'
                    ? 'Malalamiko yako yanaonekana kustahili kuchunguzwa na ACC'
                    : 'Your matter appears eligible for ACC Complaint Intake'}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {eligAnswers.issue === 'fees'
                  ? 'Note: Pure fee disputes may also require taxation before the Deputy Registrar, though overcharging or refusing to issue itemized fee accounts can be reviewed by the ACC. [CONFIRM WITH OFFICIAL ACC SOURCE]'
                  : 'You can proceed directly to the Smart Complaint Wizard. Filing is free and takes under 10 minutes.'}
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={startWizard}
                  className="px-5 py-2.5 bg-[#0B2447] text-white text-sm font-semibold rounded-md hover:bg-[#123262]"
                >
                  {copy.heroPrimaryCta}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEligStep(0);
                    setEligAnswers({});
                  }}
                  className="px-4 py-2.5 border border-slate-300 dark:border-slate-700 text-sm rounded-md"
                >
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== TRACK CASE (OTP) ====================
  if (route === 'track') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white">
            {copy.trackTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{copy.trackSubtitle}</p>
        </div>

        <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 space-y-6">
          <form onSubmit={requestOtp} className="space-y-4">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200">
              {lang === 'sw' ? 'Nambari ya Kumbukumbu (mf. ACC-2026-000142)' : 'Case Reference Number'}
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={trackRef}
                onChange={(e) => setTrackRef(e.target.value)}
                placeholder="ACC-2026-000142"
                className="flex-1 font-mono px-3.5 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426] text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#0B2447] text-white text-sm font-semibold rounded-md hover:bg-[#123262] whitespace-nowrap"
              >
                {lang === 'sw' ? 'Tuma OTP ya SMS' : 'Request 6-Digit OTP'}
              </button>
            </div>
          </form>

          {otpRequestedMsg && (
            <div className="p-4 rounded-md bg-slate-50 dark:bg-[#071426] border border-slate-200 dark:border-slate-700 space-y-4">
              <p className="text-xs text-slate-700 dark:text-slate-300">{otpRequestedMsg}</p>
              {demoOtpHint && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#0B2447] dark:text-[#E5C76B]">
                  <span>{demoOtpHint}</span>
                  <button
                    type="button"
                    onClick={() => setSmsDrawerOpen(true)}
                    className="inline-flex items-center gap-1 underline"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Open SMS Outbox</span>
                  </button>
                </div>
              )}

              <form onSubmit={verifyOtp} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="flex-1 font-mono px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1E36] text-sm"
                />
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#C9A227] text-[#0B2447] text-sm font-semibold rounded-md hover:bg-[#b59120] whitespace-nowrap"
                >
                  {lang === 'sw' ? 'Thibitisha OTP' : 'Verify & View Timeline'}
                </button>
              </form>
            </div>
          )}

          {trackError && <p className="text-sm text-red-700 dark:text-red-400">{trackError}</p>}

          {trackedCase && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-lg font-semibold text-slate-900 dark:text-white">
                    {trackedCase.reference}
                  </div>
                  <div className="text-xs text-slate-500">
                    {(CATEGORY_LABELS[trackedCase.category]?.[lang] || trackedCase.category)} · {trackedCase.county} County
                  </div>
                </div>
                <StatusLabel status={trackedCase.status} lang={lang} />
              </div>

              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {lang === 'sw' ? 'Hatua za Kesi' : 'Restricted Milestone Timeline'}
                </h3>
                {trackedCase.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-4 py-2.5 border-b border-slate-100 dark:border-slate-800 text-sm"
                  >
                    <span className="text-slate-800 dark:text-slate-200">{ev.summary}</span>
                    <span className="font-mono text-xs text-slate-500 shrink-0">
                      {new Date(ev.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== PUBLIC TRANSPARENCY DASHBOARD ====================
  if (route === 'transparency') {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white">
              {copy.transparencyTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl">
              {copy.transparencySubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={downloadTransparencyCsv}
            disabled={!stats}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0B2447] text-white text-xs font-semibold rounded-md hover:bg-[#123262] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 text-[#C9A227]" />
            <span>{lang === 'sw' ? 'Pakua Takwimu (CSV)' : 'Download Aggregate CSV'}</span>
          </button>
        </div>

        {statsLoading || !stats ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-28 bg-slate-200/70 dark:bg-slate-800 animate-pulse rounded-lg" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg">
                <div className="text-xs text-slate-500">Total Complaints Recorded</div>
                <div className="font-mono text-3xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stats.totalComplaints}
                </div>
              </div>
              <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg">
                <div className="text-xs text-slate-500">Resolved &amp; Closed Matters</div>
                <div className="font-mono text-3xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stats.closedComplaints}
                </div>
              </div>
              <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg">
                <div className="text-xs text-slate-500">Average Resolution Time</div>
                <div className="font-mono text-3xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stats.avgResolutionDays} days
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                  Complaints by Misconduct Category
                </h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.byCategory.filter((c) => !c.suppressed).map((c) => ({
                        name: CATEGORY_LABELS[c.name]?.en.split(' ')[0] || c.name,
                        count: c.count,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#0B2447" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                  Determination Outcome Breakdown
                </h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stats.byOutcome.filter((o) => !o.suppressed)}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={95}
                        label
                      >
                        {stats.byOutcome.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  County Distribution (Counts &lt; 5 Suppressed for Privacy)
                </h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                {stats.byCounty.map((c) => (
                  <div key={c.name} className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                    <div className="text-xs text-slate-500">{c.name}</div>
                    <div className="font-mono text-lg font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {c.suppressed ? '< 5 (Suppressed)' : c.count}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  // ==================== KNOWLEDGE CENTRE & FORMS ====================
  if (route === 'knowledge') {
    const filtered = kbPassages.filter((p) => {
      if (!kbQuery.trim()) return true;
      const q = kbQuery.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.titleSw.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.contentSw.toLowerCase().includes(q)
      );
    });

    const downloadPrintableForm = (formName: string, body: string) => {
      const blob = new Blob([body], { type: 'text/plain;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${formName}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white">
            {copy.knowledgeTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Plain-language procedural guides, downloadable forms, and ACC regional offices.
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={kbQuery}
            onChange={(e) => setKbQuery(e.target.value)}
            placeholder={lang === 'sw' ? 'Tafuta mwongozo au maswali...' : 'Search guides, SLAs, and FAQs...'}
            className="w-full pl-10 pr-4 py-3 bg-white dark:bg-[#0D1E36] border border-slate-300 dark:border-slate-700 rounded-md text-sm"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-2"
            >
              <div className="text-xs font-mono text-[#9A7412] dark:text-[#C9A227]">{p.category}</div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'sw' ? p.titleSw : p.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'sw' ? p.contentSw : p.content}
              </p>
            </div>
          ))}
        </div>

        {/* Forms & Regional Offices */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Forms &amp; Checklists [CONFIRM WITH OFFICIAL ACC SOURCE]
            </h2>
            <div className="space-y-2.5">
              {[
                {
                  id: 'Form_ACC_1_Complaint',
                  label: 'Form ACC-1: Statutory Complaint Affidavit Guide',
                  body: 'ADVOCATES COMPLAINTS COMMISSION — FORM ACC-1 PLACEHOLDER\n[CONFIRM WITH OFFICIAL ACC SOURCE]\n1. Complainant Full Name & ID\n2. Respondent Advocate & PC Number\n3. Statement of Facts & Dates\n4. Schedule of Exhibits',
                },
                {
                  id: 'Client_Funds_Checklist',
                  label: 'Evidence Checklist: Withheld Client Funds / Land Proceeds',
                  body: 'CLIENT FUNDS EVIDENCE CHECKLIST\n- Signed Sale Agreement / Engagement Letter\n- M-Pesa / Bank Deposit Confirmation\n- Demand Letters or WhatsApp Acknowledgements\n- Court Case / Title Deed Reference',
                },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => downloadPrintableForm(f.id, f.body)}
                  className="w-full flex items-center justify-between p-3 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left text-sm"
                >
                  <span className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
                    <FileText className="w-4 h-4 text-[#C9A227]" />
                    <span>{f.label}</span>
                  </span>
                  <Download className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>
          </div>

          <div className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              ACC Offices &amp; Contacts [CONFIRM WITH OFFICIAL ACC SOURCE]
            </h2>
            <div className="text-sm text-slate-600 dark:text-slate-300 space-y-2">
              <p><strong>Nairobi Headquarters:</strong> Cooperative Bank House, Haile Selassie Avenue (Placeholder Desk)</p>
              <p><strong>Regional Desks:</strong> Mombasa · Kisumu · Nakuru · Eldoret · Nyeri</p>
              <p><strong>Privacy Officer (DPA 2019):</strong> dpo@acc-demo.go.ke · +254 20 000 0000</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== AI MODEL CARD & SAFEGUARDS ====================
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white">
          AI Governance, Model Card &amp; Safeguards
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          Transparent documentation of every AI module in ACC Justice Desk, its human-in-the-loop controls, and bias safeguards.
        </p>
      </div>

      <div className="space-y-4">
        {[
          {
            title: '1. Intake Classification & Entity Extraction (Gemini 4 Hydrogen)',
            purpose: 'Categorizes English/Kiswahili/Sheng complaints into 9 statutory categories, extracts KES amounts, dates, court numbers, and proposes up to 3 clarifying questions.',
            limits: 'Never determines guilt or admissibility. Low-confidence outputs (<75%) and all decisions remain under human Intake Officer control.',
          },
          {
            title: '2. Explainable Risk & Priority Scoring (Deterministic Rules)',
            purpose: 'Transparently adds weighted points (Client money at risk +30, Amount >= 1M KES +20, Imminent court deadline +20, Vulnerable complainant +15, Ongoing harm +15, 3+ prior complaints +15, Waiting > 30 days +10).',
            limits: 'Zero black-box ML. Ethnicity, gender, religion, and county/region are strictly excluded from scoring.',
          },
          {
            title: '3. Case Summary & Chronology with Source Citations',
            purpose: 'Synthesizes allegations, advocate defences, contradictions, and dated events while citing [narrative] or [doc:<id>].',
            limits: 'Staff must review and mark Accepted / Edited / Rejected; feedback is logged to track model accuracy.',
          },
          {
            title: '4. RAG Help Chatbot & Formal Letter Drafting',
            purpose: 'Answers procedural questions strictly from verified ACC Knowledge Base chunks and drafts template letters marking unverified gaps as [TO BE CONFIRMED BY OFFICER].',
            limits: 'Refuses legal advice and outcome predictions; letters cannot be sent without officer/commissioner approval.',
          },
        ].map((card) => (
          <div
            key={card.title}
            className="p-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg space-y-2"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{card.title}</h2>
            <p className="text-sm text-slate-700 dark:text-slate-300">{card.purpose}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <strong>Limits &amp; Safeguards:</strong> {card.limits}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
