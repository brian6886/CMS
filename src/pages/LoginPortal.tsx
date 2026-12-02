import React, { useEffect, useState } from 'react';
import { KeyRound, Shield, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface DemoAccount {
  email: string;
  name: string;
  role: string;
  advocatePcNumber?: string;
}

const ROLE_LABELS: Record<string, string> = {
  complainant: 'Complainant (Citizen)',
  advocate: 'Advocate (Respondent)',
  intake_officer: 'Intake Officer',
  case_officer: 'Case Officer',
  commissioner: 'Commissioner',
  supervisor: 'Supervisor',
  admin: 'System Admin',
  auditor: 'Auditor (Read-Only)',
};

export const LoginPortal: React.FC = () => {
  const { loginWithCredentials, registerCitizen, lang } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('intake@acc.go.ke');
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  // Registration fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('+2547');
  const [regNationalId, setRegNationalId] = useState('');
  const [regPassword, setRegPassword] = useState('');

  useEffect(() => {
    fetch('/api/auth/demo-accounts')
      .then((r) => r.json())
      .then((d) => setDemoAccounts(d.accounts || []))
      .catch(() => null);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await loginWithCredentials(email, password);
    if (!res.ok) setError(res.error || 'Login failed.');
    setLoading(false);
  };

  const handleQuickDemo = async (accEmail: string) => {
    setError('');
    setLoading(true);
    const res = await loginWithCredentials(accEmail, 'demo1234');
    if (!res.ok) setError(res.error || 'Demo login failed.');
    setLoading(false);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await registerCitizen({
      name: regName,
      email: regEmail,
      phone: regPhone,
      password: regPassword,
      nationalId: regNationalId,
      preferredLang: lang,
    });
    if (!res.ok) setError(res.error || 'Registration failed.');
    setLoading(false);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Auth Form */}
      <div className="lg:col-span-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#071426] rounded-md">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 py-2 text-xs font-semibold rounded transition-colors ${
              mode === 'login'
                ? 'bg-white dark:bg-[#0D1E36] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`flex-1 py-2 text-xs font-semibold rounded transition-colors ${
              mode === 'register'
                ? 'bg-white dark:bg-[#0D1E36] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Citizen Registration
          </button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
              ACC Portal Sign In
            </h1>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              />
            </div>
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#0B2447] text-white text-sm font-semibold rounded-md hover:bg-[#123262] disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4 text-[#C9A227]" />
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
              Create Citizen Account
            </h1>
            <div>
              <label className="block text-xs font-medium mb-1">Full Name</label>
              <input
                type="text"
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Phone (+254...)</label>
                <input
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  className="w-full font-mono px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">National ID (Encrypted at rest)</label>
              <input
                type="text"
                value={regNationalId}
                onChange={(e) => setRegNationalId(e.target.value)}
                placeholder="Optional"
                className="w-full font-mono px-3.5 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Password (6+ characters)</label>
              <input
                type="password"
                required
                minLength={6}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426]"
              />
            </div>
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#0B2447] text-white text-sm font-semibold rounded-md hover:bg-[#123262] inline-flex items-center justify-center gap-2"
            >
              <UserPlus className="w-4 h-4 text-[#C9A227]" />
              <span>{loading ? 'Creating Account...' : 'Register & Continue'}</span>
            </button>
          </form>
        )}
      </div>

      {/* Right: Instant Role Switcher for Hackathon Judging */}
      <div className="lg:col-span-7 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Shield className="w-4 h-4 text-[#C9A227]" />
              <span>Demo Role Directory (Password: <code className="font-mono">demo1234</code>)</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Every role enforces server-side RBAC and object-level access boundaries. Click any persona to sign in directly.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {demoAccounts.map((acc) => (
            <button
              key={acc.email}
              type="button"
              disabled={loading}
              onClick={() => handleQuickDemo(acc.email)}
              className="text-left p-3.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#0B2447] dark:hover:border-[#C9A227] hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0B2447] dark:text-[#E5C76B]">
                  {ROLE_LABELS[acc.role] || acc.role}
                </span>
                {acc.advocatePcNumber && (
                  <span className="font-mono text-[11px] text-slate-500">{acc.advocatePcNumber}</span>
                )}
              </div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">{acc.name}</div>
              <div className="font-mono text-[11px] text-slate-500">{acc.email}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
