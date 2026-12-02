import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { SafeUser } from '../types/acc';
import type { Lang } from '../i18n/translations';

export type ActiveRoute =
  | 'home'
  | 'wizard'
  | 'track'
  | 'eligibility'
  | 'transparency'
  | 'knowledge'
  | 'model_card'
  | 'login'
  | 'complainant'
  | 'advocate'
  | 'staff'
  | 'admin';

interface AppContextValue {
  route: ActiveRoute;
  setRoute: (r: ActiveRoute) => void;
  lang: Lang;
  setLang: (l: Lang) => void;
  darkMode: boolean;
  setDarkMode: (v: boolean) => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  largeText: boolean;
  setLargeText: (v: boolean) => void;
  user: SafeUser | null;
  token: string | null;
  loginWithCredentials: (email: string, password: string) => Promise<{ ok: boolean; error?: string; user?: SafeUser }>;
  registerCitizen: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    nationalId?: string;
    preferredLang: Lang;
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  apiFetch: (url: string, options?: RequestInit) => Promise<Response>;
  smsDrawerOpen: boolean;
  setSmsDrawerOpen: (v: boolean) => void;
  selectedCaseId: string | null;
  setSelectedCaseId: (id: string | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<ActiveRoute>('home');
  const [lang, setLang] = useState<Lang>('en');
  const [darkMode, setDarkMode] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [smsDrawerOpen, setSmsDrawerOpen] = useState(false);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('dark', darkMode);
    html.classList.toggle('acc-high-contrast', highContrast);
    html.classList.toggle('acc-large-text', largeText);
  }, [darkMode, highContrast, largeText]);

  const apiFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers || {});
      if (!headers.has('Content-Type') && options.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return fetch(url, { ...options, headers });
    },
    [token]
  );

  const routeForRole = (role: SafeUser['role']): ActiveRoute => {
    if (role === 'complainant') return 'complainant';
    if (role === 'advocate') return 'advocate';
    if (role === 'admin' || role === 'auditor') return 'admin';
    return 'staff';
  };

  const loginWithCredentials = async (email: string, password: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Login failed.' };
      setToken(data.token);
      setUser(data.user);
      setLang(data.user.preferredLang || 'en');
      setRoute(routeForRole(data.user.role));
      return { ok: true, user: data.user };
    } catch {
      return { ok: false, error: 'Network error while signing in.' };
    }
  };

  const registerCitizen = async (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    nationalId?: string;
    preferredLang: Lang;
  }) => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Registration failed.' };
      setToken(data.token);
      setUser(data.user);
      setLang(payload.preferredLang);
      setRoute('complainant');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error during registration.' };
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setSelectedCaseId(null);
    setRoute('home');
  };

  return (
    <AppContext.Provider
      value={{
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
        token,
        loginWithCredentials,
        registerCitizen,
        logout,
        apiFetch,
        smsDrawerOpen,
        setSmsDrawerOpen,
        selectedCaseId,
        setSelectedCaseId,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
