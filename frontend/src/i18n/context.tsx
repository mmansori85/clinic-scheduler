import React, { createContext, useContext, useState, useEffect } from 'react';
import { translations, Language, TranslationKey } from './translations';

export type CalendarType = 'persian' | 'gregorian';

export interface SolarHijriDateParts {
  year: number;
  month: number;
  day: number;
  weekday: string;
}

interface I18nContextType {
  language: Language;
  direction: 'ltr' | 'rtl';
  calendarType: CalendarType;
  setLanguage: (lang: Language) => void;
  setCalendarType: (cal: CalendarType) => void;
  t: (key: TranslationKey) => string;
  formatDate: (date: Date | string, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (date: Date | string) => string;
  formatSolarHijri: (date: Date | string, options?: Intl.DateTimeFormatOptions) => string;
  getSolarHijriDateParts: (date: Date | string) => SolarHijriDateParts;
}

const I18nContext = createContext<I18nContextType | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('ortho_lang');
    return (saved === 'fa' || saved === 'en') ? saved : 'en';
  });

  // Default calendar is Solar Hijri ('persian')
  const [calendarType, setCalendarTypeState] = useState<CalendarType>(() => {
    const saved = localStorage.getItem('ortho_cal_type');
    return (saved === 'gregorian' || saved === 'persian') ? saved : 'persian';
  });

  const direction = language === 'fa' ? 'rtl' : 'ltr';

  useEffect(() => {
    localStorage.setItem('ortho_lang', language);
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
    if (language === 'fa') {
      document.body.classList.add('font-farsi');
    } else {
      document.body.classList.remove('font-farsi');
    }
  }, [language, direction]);

  useEffect(() => {
    localStorage.setItem('ortho_cal_type', calendarType);
  }, [calendarType]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
  };

  const setCalendarType = (cal: CalendarType) => {
    setCalendarTypeState(cal);
  };

  const t = (key: TranslationKey): string => {
    const dict = translations[language] || translations.en;
    return dict[key] || translations.en[key] || (key as string);
  };

  /**
   * Formats date according to current language and calendar type (defaults to Solar Hijri/Persian).
   */
  const formatDate = (date: Date | string, options?: Intl.DateTimeFormatOptions): string => {
    if (!date) return '';
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '';

    const baseLocale = language === 'fa' ? 'fa-IR' : 'en-US';
    const calTag = calendarType === 'persian' ? 'persian' : 'gregory';
    const locale = `${baseLocale}-u-ca-${calTag}`;

    const defaultOptions: Intl.DateTimeFormatOptions = options || {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    };

    return new Intl.DateTimeFormat(locale, defaultOptions).format(d);
  };

  /**
   * Formats date specifically in Solar Hijri (Iranian / Shamsi) calendar.
   */
  const formatSolarHijri = (date: Date | string, options?: Intl.DateTimeFormatOptions): string => {
    if (!date) return '';
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '';

    const baseLocale = language === 'fa' ? 'fa-IR' : 'en-US';
    const locale = `${baseLocale}-u-ca-persian`;

    const defaultOptions: Intl.DateTimeFormatOptions = options || {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    };

    return new Intl.DateTimeFormat(locale, defaultOptions).format(d);
  };

  /**
   * Parses a Date into its Solar Hijri numerical components (Year, Month, Day, Weekday).
   */
  const getSolarHijriDateParts = (date: Date | string): SolarHijriDateParts => {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) {
      return { year: 0, month: 0, day: 0, weekday: '' };
    }

    try {
      const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        weekday: 'short',
      }).formatToParts(d);

      let year = 0;
      let month = 0;
      let day = 0;
      let weekday = '';

      for (const p of parts) {
        if (p.type === 'year') year = parseInt(p.value, 10);
        if (p.type === 'month') month = parseInt(p.value, 10);
        if (p.type === 'day') day = parseInt(p.value, 10);
        if (p.type === 'weekday') weekday = p.value;
      }

      return { year, month, day, weekday };
    } catch {
      return { year: 0, month: 0, day: 0, weekday: '' };
    }
  };

  const formatTime = (date: Date | string): string => {
    if (!date) return '';
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '';

    const locale = language === 'fa' ? 'fa-IR' : 'en-US';
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  };

  return (
    <I18nContext.Provider
      value={{
        language,
        direction,
        calendarType,
        setLanguage,
        setCalendarType,
        t,
        formatDate,
        formatTime,
        formatSolarHijri,
        getSolarHijriDateParts,
      }}
    >
      <div dir={direction} className={language === 'fa' ? 'font-farsi' : ''}>
        {children}
      </div>
    </I18nContext.Provider>
  );
};

export const useI18n = () => {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
};
