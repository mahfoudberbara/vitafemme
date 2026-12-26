import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { getLanguageInfo, LanguageInfo } from '../i18n/languages';
import { EN_TRANSLATIONS, TRANSLATIONS } from '../i18n/translations';

interface AppContextValue {
  language: string;
  languageInfo: LanguageInfo;
  setLanguage: (code: string) => void;
  currency: string;
  setCurrency: (code: string) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  notificationsEnabled: boolean;
  hydrationReminder: boolean;
  setHydrationReminder: (enabled: boolean) => void;
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  t: (key: string, vars?: Record<string, string | number>) => string;
  formatMoney: (amount: number) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_LANG_KEY = 'vf_language';
const STORAGE_CURRENCY_KEY = 'vf_currency';
const STORAGE_DARK_KEY = 'vf_dark_mode';
const STORAGE_HYDRATION_KEY = 'vf_hydration_reminder';

export function AppProvider({ children }: { children: ReactNode }) {
  // English is the default entry language for worldwide accessibility
  const [language, setLanguageState] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_LANG_KEY) || 'en';
    } catch {
      return 'en';
    }
  });

  const [currency, setCurrencyState] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_CURRENCY_KEY) || 'USD';
    } catch {
      return 'USD';
    }
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_DARK_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [hydrationReminder, setHydrationReminderState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_HYDRATION_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission === 'granted';
    }
    return false;
  });

  const languageInfo = getLanguageInfo(language);

  useEffect(() => {
    document.documentElement.lang = languageInfo.code;
    document.documentElement.dir = languageInfo.dir;
  }, [languageInfo]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const setLanguage = useCallback((code: string) => {
    const info = getLanguageInfo(code);
    setLanguageState(info.code);
    try {
      localStorage.setItem(STORAGE_LANG_KEY, info.code);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setCurrency = useCallback((code: string) => {
    setCurrencyState(code);
    try {
      localStorage.setItem(STORAGE_CURRENCY_KEY, code);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_DARK_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const setHydrationReminder = useCallback((enabled: boolean) => {
    setHydrationReminderState(enabled);
    try {
      localStorage.setItem(STORAGE_HYDRATION_KEY, String(enabled));
    } catch {
      // ignore storage errors
    }
  }, []);

  const requestNotificationPermission = useCallback(async (): Promise<NotificationPermission | 'unsupported'> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    const result = await Notification.requestPermission();
    setNotificationsEnabled(result === 'granted');
    return result;
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const dict = TRANSLATIONS[languageInfo.code] || EN_TRANSLATIONS;
      let text = dict[key] ?? EN_TRANSLATIONS[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return text;
    },
    [languageInfo.code]
  );

  const formatMoney = useCallback(
    (amount: number) => {
      try {
        return new Intl.NumberFormat(languageInfo.locale, {
          style: 'currency',
          currency,
          maximumFractionDigits: Math.abs(amount) % 1 === 0 ? 0 : 2,
        }).format(amount);
      } catch {
        return `${amount.toLocaleString()} ${currency}`;
      }
    },
    [languageInfo.locale, currency]
  );

  return (
    <AppContext.Provider
      value={{
        language: languageInfo.code,
        languageInfo,
        setLanguage,
        currency,
        setCurrency,
        darkMode,
        toggleDarkMode,
        notificationsEnabled,
        hydrationReminder,
        setHydrationReminder,
        requestNotificationPermission,
        t,
        formatMoney,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
