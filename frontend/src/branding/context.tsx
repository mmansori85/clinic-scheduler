import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';

export type AccentColor = 'blue' | 'teal' | 'emerald' | 'indigo' | 'rose' | 'amber';

export interface PracticeBranding {
  clinicNameEn: string;
  clinicNameFa: string;
  doctorNameEn: string;
  doctorNameFa: string;
  specialtyEn: string;
  specialtyFa: string;
  logoDataUrl: string | null;
  accentColor: AccentColor;
  demoMode: boolean;
}

export const ACCENT_PALETTES: Record<
  AccentColor,
  {
    labelEn: string;
    labelFa: string;
    swatch: string;
    shades: Record<string, string>;
  }
> = {
  blue: {
    labelEn: 'Clinical Blue',
    labelFa: 'آبی پزشکی',
    swatch: '#0171c7',
    shades: {
      50: '240 247 255',
      100: '224 239 254',
      200: '186 224 253',
      300: '124 199 251',
      400: '54 171 247',
      500: '12 143 233',
      600: '1 113 199',
      700: '2 91 162',
      800: '6 77 133',
      900: '11 64 110',
      950: '7 41 73',
    },
  },
  teal: {
    labelEn: 'Surgical Teal',
    labelFa: 'فیروزه‌ای اتاق عمل',
    swatch: '#0d9488',
    shades: {
      50: '240 253 250',
      100: '204 251 241',
      200: '153 246 228',
      300: '94 234 212',
      400: '45 212 191',
      500: '20 184 166',
      600: '13 148 136',
      700: '15 118 110',
      800: '17 94 89',
      900: '19 78 74',
      950: '4 47 46',
    },
  },
  emerald: {
    labelEn: 'Emerald Care',
    labelFa: 'سبز زمردی سلامت',
    swatch: '#059669',
    shades: {
      50: '236 253 245',
      100: '209 250 229',
      200: '167 243 208',
      300: '110 231 183',
      400: '52 211 153',
      500: '16 185 129',
      600: '5 150 105',
      700: '4 120 87',
      800: '6 95 70',
      900: '6 78 59',
      950: '2 44 34',
    },
  },
  indigo: {
    labelEn: 'Royal Indigo',
    labelFa: 'نیلی تخصصی',
    swatch: '#4f46e5',
    shades: {
      50: '238 242 255',
      100: '224 231 255',
      200: '199 210 254',
      300: '165 180 252',
      400: '129 140 248',
      500: '99 102 241',
      600: '79 70 229',
      700: '67 56 202',
      800: '55 48 163',
      900: '49 46 129',
      950: '30 27 75',
    },
  },
  rose: {
    labelEn: 'Warm Rose',
    labelFa: 'زرشکی مدرن',
    swatch: '#e11d48',
    shades: {
      50: '255 241 242',
      100: '255 228 230',
      200: '254 205 211',
      300: '253 164 175',
      400: '251 113 133',
      500: '244 63 94',
      600: '225 29 72',
      700: '190 18 60',
      800: '159 18 57',
      900: '136 19 55',
      950: '76 5 25',
    },
  },
  amber: {
    labelEn: 'Amber Gold',
    labelFa: 'طلایی گرم',
    swatch: '#d97706',
    shades: {
      50: '255 251 235',
      100: '254 243 199',
      200: '253 230 138',
      300: '252 211 77',
      400: '251 191 36',
      500: '245 158 11',
      600: '217 119 6',
      700: '180 83 9',
      800: '146 64 14',
      900: '120 53 15',
      950: '69 26 3',
    },
  },
};

export const DEFAULT_BRANDING: PracticeBranding = {
  clinicNameEn: 'Clinic Scheduler',
  clinicNameFa: 'سامانه مدیریت مطب و جراحی',
  doctorNameEn: '',
  doctorNameFa: '',
  specialtyEn: 'Orthopedic Surgery',
  specialtyFa: 'جراحی و تخصص ارتوپدی',
  logoDataUrl: null,
  accentColor: 'blue',
  demoMode: false,
};

interface BrandingContextType {
  isInitialized: boolean;
  loadingBranding: boolean;
  branding: PracticeBranding;
  displayClinicName: string;
  displayDoctorName: string;
  displaySpecialty: string;
  refreshBranding: () => Promise<void>;
  applyBrandingUpdate: (branding: PracticeBranding, initialized?: boolean) => void;
  previewAccentColor: (color: AccentColor) => void;
}

const BrandingContext = createContext<BrandingContextType | null>(null);

export function applyThemePalette(color: AccentColor) {
  const palette = ACCENT_PALETTES[color] || ACCENT_PALETTES.blue;
  const root = document.documentElement;
  Object.entries(palette.shades).forEach(([shade, rgb]) => {
    root.style.setProperty(`--brand-${shade}`, rgb);
  });
}

export const BrandingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { language, t } = useI18n();
  const [isInitialized, setIsInitialized] = useState(true);
  const [loadingBranding, setLoadingBranding] = useState(true);
  const [branding, setBranding] = useState<PracticeBranding>(DEFAULT_BRANDING);

  const refreshBranding = async () => {
    try {
      const res = await api.getBranding();
      setIsInitialized(res.isInitialized);
      setBranding({ ...DEFAULT_BRANDING, ...res.branding });
      applyThemePalette(res.branding?.accentColor || 'blue');
    } catch {
      // Fallback safely if offline or server booting
      applyThemePalette(branding.accentColor);
    } finally {
      setLoadingBranding(false);
    }
  };

  useEffect(() => {
    refreshBranding();
  }, []);

  const applyBrandingUpdate = (next: PracticeBranding, initialized?: boolean) => {
    setBranding({ ...DEFAULT_BRANDING, ...next });
    applyThemePalette(next.accentColor || 'blue');
    if (typeof initialized === 'boolean') {
      setIsInitialized(initialized);
    }
  };

  const previewAccentColor = (color: AccentColor) => {
    applyThemePalette(color);
  };

  const displayClinicName =
    language === 'fa'
      ? branding.clinicNameFa || branding.clinicNameEn || t('app_title')
      : branding.clinicNameEn || branding.clinicNameFa || t('app_title');

  const displayDoctorName =
    language === 'fa'
      ? branding.doctorNameFa || branding.doctorNameEn || ''
      : branding.doctorNameEn || branding.doctorNameFa || '';

  const displaySpecialty =
    language === 'fa'
      ? branding.specialtyFa || branding.specialtyEn || ''
      : branding.specialtyEn || branding.specialtyFa || '';

  // Keep browser tab title synchronized with the practice's own name
  useEffect(() => {
    if (loadingBranding) return;
    if (!isInitialized) {
      document.title = language === 'fa' ? 'راه‌اندازی اولیه سامانه مطب' : 'Initial Practice Setup';
      return;
    }
    const parts = [displayClinicName, displayDoctorName].filter(Boolean);
    document.title = parts.join(' — ') || t('app_title');
  }, [displayClinicName, displayDoctorName, isInitialized, loadingBranding, language]);

  return (
    <BrandingContext.Provider
      value={{
        isInitialized,
        loadingBranding,
        branding,
        displayClinicName,
        displayDoctorName,
        displaySpecialty,
        refreshBranding,
        applyBrandingUpdate,
        previewAccentColor,
      }}
    >
      {children}
    </BrandingContext.Provider>
  );
};

export const useBranding = () => {
  const ctx = useContext(BrandingContext);
  if (!ctx) {
    throw new Error('useBranding must be used within a BrandingProvider');
  }
  return ctx;
};
