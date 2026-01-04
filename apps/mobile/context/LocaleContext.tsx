import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { Locale, translations, getStoredLocale, setStoredLocale, LOCALE_NAMES } from '@/lib/i18n';

interface LocaleContextType {
  locale: Locale;
  setLocale: (locale: Locale) => Promise<void>;
  t: (key: string) => string;
  localeNames: typeof LOCALE_NAMES;
}

const LocaleContext = createContext<LocaleContextType | undefined>(undefined);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('tr');
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    loadStoredLocale();
  }, []);

  const loadStoredLocale = async () => {
    const stored = await getStoredLocale();
    setLocaleState(stored);
    setIsLoaded(true);
  };

  const setLocale = useCallback(async (newLocale: Locale) => {
    setLocaleState(newLocale);
    await setStoredLocale(newLocale);
  }, []);

  const t = useCallback((key: string): string => {
    return translations[locale]?.[key] || translations.en[key] || key;
  }, [locale]);

  // Don't render children until locale is loaded
  if (!isLoaded) {
    return null;
  }

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t, localeNames: LOCALE_NAMES }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const context = useContext(LocaleContext);
  if (context === undefined) {
    throw new Error('useLocale must be used within a LocaleProvider');
  }
  return context;
}
