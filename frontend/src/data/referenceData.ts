export interface IssuingCountryOption {
  value: string;
  labelEn: string;
  labelFa: string;
}

export const ISSUING_COUNTRIES: IssuingCountryOption[] = [
  { value: 'Iran', labelEn: 'Iran', labelFa: 'ایران' },
  { value: 'Afghanistan', labelEn: 'Afghanistan', labelFa: 'افغانستان' },
  { value: 'Iraq', labelEn: 'Iraq', labelFa: 'عراق' },
  { value: 'Turkey', labelEn: 'Turkey', labelFa: 'ترکیه' },
  { value: 'UAE', labelEn: 'United Arab Emirates', labelFa: 'امارات متحده عربی' },
  { value: 'Germany', labelEn: 'Germany', labelFa: 'آلمان' },
  { value: 'United Kingdom', labelEn: 'United Kingdom', labelFa: 'بریتانیا' },
  { value: 'United States', labelEn: 'United States', labelFa: 'ایالات متحده آمریکا' },
  { value: 'Canada', labelEn: 'Canada', labelFa: 'کانادا' },
  { value: 'Australia', labelEn: 'Australia', labelFa: 'استرالیا' },
];

const COUNTRY_CODE_ALIASES: Record<string, string> = {
  IR: 'Iran',
  IRN: 'Iran',
  ایران: 'Iran',
  AF: 'Afghanistan',
  IQ: 'Iraq',
  TR: 'Turkey',
  AE: 'UAE',
  DE: 'Germany',
  GB: 'United Kingdom',
  UK: 'United Kingdom',
  US: 'United States',
  USA: 'United States',
  CA: 'Canada',
  AU: 'Australia',
};

export function formatIssuingCountry(raw: string | undefined | null, language: 'en' | 'fa'): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'unspecified') {
    return language === 'fa' ? 'ایران' : 'Iran';
  }
  const canonical = COUNTRY_CODE_ALIASES[trimmed] || COUNTRY_CODE_ALIASES[trimmed.toUpperCase()] || trimmed;
  const match = ISSUING_COUNTRIES.find(
    (c) =>
      c.value.toLowerCase() === canonical.toLowerCase() ||
      c.labelEn.toLowerCase() === canonical.toLowerCase() ||
      c.labelFa === canonical
  );
  if (match) {
    return language === 'fa' ? match.labelFa : match.labelEn;
  }
  return trimmed;
}

export interface MedicalSpecialtyOption {
  id: string;
  en: string;
  fa: string;
}

export const MEDICAL_SPECIALTIES: MedicalSpecialtyOption[] = [
  { id: 'orthopedic_surgery', en: 'Orthopedic Surgery', fa: 'جراحی و تخصص ارتوپدی' },
  { id: 'general_surgery', en: 'General Surgery', fa: 'جراحی عمومی' },
  { id: 'neurosurgery', en: 'Neurosurgery', fa: 'جراحی مغز و اعصاب' },
  { id: 'plastic_surgery', en: 'Plastic & Reconstructive Surgery', fa: 'جراحی پلاستیک و زیبایی' },
  { id: 'cardiovascular_surgery', en: 'Cardiovascular Surgery', fa: 'جراحی قلب و عروق' },
  { id: 'ophthalmology', en: 'Ophthalmology', fa: 'چشم‌پزشکی و جراحی چشم' },
  { id: 'ent', en: 'ENT (Otolaryngology)', fa: 'گوش، حلق و بینی' },
  { id: 'urology', en: 'Urology', fa: 'ارولوژی و جراحی کلیه' },
  { id: 'obgyn', en: 'Gynecology & Obstetrics', fa: 'زنان، زایمان و نازایی' },
  { id: 'cardiology', en: 'Cardiology', fa: 'تخصص قلب و عروق' },
  { id: 'dermatology', en: 'Dermatology', fa: 'پوست، مو و زیبایی' },
  { id: 'dentistry', en: 'Dentistry & Oral Surgery', fa: 'دندانپزشکی و جراحی فک و صورت' },
  { id: 'internal_medicine', en: 'Internal Medicine', fa: 'تخصص داخلی' },
  { id: 'pediatrics', en: 'Pediatrics', fa: 'تخصص کودکان و نوزادان' },
  { id: 'pmr', en: 'Physical Medicine & Rehabilitation', fa: 'طب فیزیکی و توانبخشی' },
];

export function findSpecialtyPresetId(en: string, fa: string): string {
  const normEn = (en || '').trim().toLowerCase();
  const normFa = (fa || '').trim();
  const match = MEDICAL_SPECIALTIES.find(
    (s) => s.en.toLowerCase() === normEn || (normFa && s.fa === normFa)
  );
  return match ? match.id : 'custom';
}
