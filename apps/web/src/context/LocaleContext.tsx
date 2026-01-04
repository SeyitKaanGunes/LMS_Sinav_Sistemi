'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Locale, t, translations, LOCALE_NAMES } from '@/lib/i18n';

interface LocaleContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: keyof typeof translations.en) => string;
  localeNames: typeof LOCALE_NAMES;
}

const LocaleContext = createContext<LocaleContextType | undefined>(undefined);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('tr');

  useEffect(() => {
    const stored = localStorage.getItem('locale') as Locale | null;
    if (stored && (stored === 'tr' || stored === 'en' || stored === 'de')) {
      setLocaleState(stored);
    }
  }, []);

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
    localStorage.setItem('locale', newLocale);
  };

  const translate = (key: keyof typeof translations.en): string => {
    return t(key, locale);
  };

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t: translate, localeNames: LOCALE_NAMES }}>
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
