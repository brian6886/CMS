import React, { useState } from 'react';
import { Contrast, Globe, LogOut, Menu, Moon, Smartphone, Sun, Type, X } from 'lucide-react';
import { HelpChatbot } from './components/HelpChatbot';
import { ScalesLogo } from './components/ScalesLogo';
import { SmsConsoleDrawer } from './components/SmsConsoleDrawer';
import { AppProvider, useApp, type ActiveRoute } from './context/AppContext';
import { UI_COPY } from './i18n/translations';
import { AdminConsole } from './pages/AdminConsole';
import { AdvocatePortal } from './pages/AdvocatePortal';
import { ComplainantPortal } from './pages/ComplainantPortal';
import { ComplaintWizard } from './pages/ComplaintWizard';
import { LoginPortal } from './pages/LoginPortal';
import { PublicPortal } from './pages/PublicPortal';
import { StaffWorkspace } from './pages/StaffWorkspace';

const AppShell: React.FC = () => {
  const {
    route,
    setRoute,
    lang,
    setLang,
    darkMode,
    setDarkMode,
    highContrast,
    setHighContrast,
    largeText,
    setLargeText,
    user,
    logout,
    setSmsDrawerOpen,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const copy = UI_COPY[lang];

  const openPortal = () => {
    if (!user) {
      setRoute('login');
      return;
    }
    if (user.role === 'complainant') setRoute('complainant');
    else if (user.role === 'advocate') setRoute('advocate');
    else if (user.role === 'admin' || user.role === 'auditor') setRoute('admin');
    else setRoute('staff');
  };

  const navClick = (r: ActiveRoute) => {
    setRoute(r);
    setMobileMenuOpen(false);
  };

  const renderMain = () => {
    if (route === 'wizard') return <ComplaintWizard />;
    if (route === 'login') return <LoginPortal />;
    if (route === 'complainant') {
      return user?.role === 'complainant' || user?.role === 'admin' ? <ComplainantPortal /> : <LoginPortal />;
    }
    if (route === 'advocate') {
      return user?.role === 'advocate' || user?.role === 'admin' ? <AdvocatePortal /> : <LoginPortal />;
    }
    if (route === 'staff') {
      return user && !['complainant', 'advocate', 'visitor'].includes(user.role) ? (
        <StaffWorkspace />
      ) : (
        <LoginPortal />
      );
    }
    if (route === 'admin') {
      return user && ['admin', 'auditor', 'supervisor', 'commissioner'].includes(user.role) ? (
        <AdminConsole />
      ) : (
        <LoginPortal />
      );
    }
    return <PublicPortal />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F4] dark:bg-[#071426] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Subtle Kenyan woven geometric motif border */}
      <div className="kenyan-motif-border w-full no-print" aria-hidden="true" />

      {/* Strict 3-Zone Top Navigation Contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0B2447]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Clean single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navClick('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#C9A227] rounded"
          >
            <ScalesLogo className="w-7 h-7 shrink-0" />
            <span className="font-display text-lg font-semibold tracking-tight text-[#0B2447] dark:text-white">
              {copy.brand}
            </span>
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-200">
            <button
              type="button"
              onClick={() => navClick('home')}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B2447] dark:hover:text-[#C9A227] hover:underline underline-offset-4 ${
                route === 'home' ? 'text-[#0B2447] dark:text-[#C9A227] font-semibold' : ''
              }`}
            >
              {copy.navPublic}
            </button>
            <button
              type="button"
              onClick={() => navClick('track')}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B2447] dark:hover:text-[#C9A227] hover:underline underline-offset-4 ${
                route === 'track' ? 'text-[#0B2447] dark:text-[#C9A227] font-semibold' : ''
              }`}
            >
              {copy.navTrack}
            </button>
            <button
              type="button"
              onClick={() => navClick('transparency')}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B2447] dark:hover:text-[#C9A227] hover:underline underline-offset-4 ${
                route === 'transparency' ? 'text-[#0B2447] dark:text-[#C9A227] font-semibold' : ''
              }`}
            >
              {copy.navTransparency}
            </button>
            <button
              type="button"
              onClick={() => navClick('knowledge')}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B2447] dark:hover:text-[#C9A227] hover:underline underline-offset-4 ${
                route === 'knowledge' ? 'text-[#0B2447] dark:text-[#C9A227] font-semibold' : ''
              }`}
            >
              {copy.navKnowledge}
            </button>
            <button
              type="button"
              onClick={openPortal}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B2447] dark:hover:text-[#C9A227] hover:underline underline-offset-4 ${
                ['login', 'complainant', 'advocate', 'staff', 'admin'].includes(route)
                  ? 'text-[#0B2447] dark:text-[#C9A227] font-semibold'
                  : ''
              }`}
            >
              {user ? copy.ctaWorkspace : copy.navPortals}
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA button + mobile menu trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navClick('wizard')}
              className="hidden sm:inline-flex items-center px-4 py-2 bg-[#0B2447] dark:bg-[#C9A227] text-white dark:text-[#0B2447] text-xs font-semibold rounded-md hover:bg-[#123262] dark:hover:bg-[#d6b13c] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.ctaFile}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B2447] px-4 py-3 space-y-2">
            {(
              [
                ['home', copy.navPublic],
                ['wizard', copy.ctaFile],
                ['eligibility', copy.heroSecondaryCta],
                ['track', copy.navTrack],
                ['transparency', copy.navTransparency],
                ['knowledge', copy.navKnowledge],
              ] as [ActiveRoute, string][]
            ).map(([r, label]) => (
              <button
                key={r}
                type="button"
                onClick={() => navClick(r)}
                className="block w-full text-left py-2 text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                openPortal();
              }}
              className="block w-full text-left py-2 text-sm font-semibold text-[#0B2447] dark:text-[#C9A227]"
            >
              {user ? copy.ctaWorkspace : copy.navPortals}
            </button>
          </div>
        )}
      </header>

      {/* Slim Utility & Accessibility Ribbon (outside Top Bar Contract) */}
      <div className="bg-white dark:bg-[#09182E] border-b border-slate-200 dark:border-slate-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {user ? (
              <div className="flex items-center gap-2.5">
                <span className="text-slate-600 dark:text-slate-300">
                  Signed in: <strong>{user.name}</strong> ({user.role.replace('_', ' ')})
                </span>
                {['intake_officer', 'case_officer', 'commissioner', 'supervisor', 'admin', 'auditor'].includes(user.role) && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRoute('staff')}
                      className={`underline underline-offset-4 ${route === 'staff' ? 'font-semibold text-[#0B2447] dark:text-[#C9A227]' : 'text-slate-500'}`}
                    >
                      Staff Queue
                    </button>
                    {['admin', 'auditor', 'supervisor', 'commissioner'].includes(user.role) && (
                      <button
                        type="button"
                        onClick={() => setRoute('admin')}
                        className={`underline underline-offset-4 ${route === 'admin' ? 'font-semibold text-[#0B2447] dark:text-[#C9A227]' : 'text-slate-500'}`}
                      >
                        Admin &amp; Audit
                      </button>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 hover:underline"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setRoute('login')}
                className="text-slate-600 dark:text-slate-300 hover:text-[#0B2447] dark:hover:text-[#C9A227] font-medium"
              >
                Role Demo Sign In (Citizen · Advocate · Officer · Commissioner · Auditor) →
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSmsDrawerOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#C9A227]" />
              <span>SMS Outbox</span>
            </button>
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'sw' : 'en')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
              aria-label="Switch language between English and Kiswahili"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'EN / SW' : 'SW / EN'}</span>
            </button>
            <button
              type="button"
              onClick={() => setLargeText(!largeText)}
              title="Toggle large text"
              aria-label="Toggle large text"
              className={`p-1.5 rounded border ${
                largeText ? 'border-[#0B2447] bg-[#0B2447] text-white' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setHighContrast(!highContrast)}
              title="Toggle high contrast"
              aria-label="Toggle high contrast"
              className={`p-1.5 rounded border ${
                highContrast ? 'border-[#0B2447] bg-[#0B2447] text-white' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Contrast className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              title="Toggle dark mode"
              aria-label="Toggle dark mode"
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Viewport */}
      <main className="flex-1">{renderMain()}</main>

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B2447] mt-12 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-300">
          <div className="space-y-1">
            <div className="font-semibold text-slate-800 dark:text-white">
              ACC Justice Desk · Advocates Complaints Commission of Kenya
            </div>
            <p>{copy.footerNotice}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => setRoute('eligibility')} className="hover:underline">
              Eligibility
            </button>
            <button type="button" onClick={() => setRoute('model_card')} className="hover:underline">
              AI Model Card
            </button>
            <button type="button" onClick={() => setRoute('knowledge')} className="hover:underline">
              Privacy &amp; DPA 2019
            </button>
            <button type="button" onClick={() => setRoute('transparency')} className="hover:underline">
              Transparency Stats
            </button>
          </div>
        </div>
      </footer>

      <HelpChatbot />
      <SmsConsoleDrawer />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
