import React, { useState } from 'react';
import { api } from '../services/api';
import { User } from '../types';
import { useI18n } from '../i18n/context';
import { ACCENT_PALETTES, AccentColor, useBranding } from '../branding/context';
import { MEDICAL_SPECIALTIES } from '../data/referenceData';
import {
  Stethoscope,
  Languages,
  Upload,
  Trash2,
  Check,
  Sparkles,
  ArrowRight,
  Lock,
  Mail,
  User as UserIcon,
  Building2,
  AlertCircle,
} from 'lucide-react';

interface Props {
  onComplete: (user: User) => void;
}

export const SetupWizard: React.FC<Props> = ({ onComplete }) => {
  const { language, setLanguage, t } = useI18n();
  const { applyBrandingUpdate, previewAccentColor } = useBranding();

  const [doctorNameFa, setDoctorNameFa] = useState('');
  const [doctorNameEn, setDoctorNameEn] = useState('');
  const [clinicNameFa, setClinicNameFa] = useState('');
  const [clinicNameEn, setClinicNameEn] = useState('');
  const [specialtyPreset, setSpecialtyPreset] = useState('orthopedic_surgery');
  const [specialtyFa, setSpecialtyFa] = useState('جراحی و تخصص ارتوپدی');
  const [specialtyEn, setSpecialtyEn] = useState('Orthopedic Surgery');
  const [accentColor, setAccentColor] = useState<AccentColor>('blue');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loadDemoData, setLoadDemoData] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectColor = (color: AccentColor) => {
    setAccentColor(color);
    previewAccentColor(color);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError(language === 'fa' ? 'لطفاً یک فایل تصویر معتبر انتخاب کنید.' : 'Please select a valid image file.');
      return;
    }
    if (file.size > 450 * 1024) {
      setError(language === 'fa' ? 'حجم تصویر لوگو نباید بیش از ۴۵۰ کیلوبایت باشد.' : 'Logo image must be under 450 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!doctorNameFa.trim() && !doctorNameEn.trim()) {
      setError(
        language === 'fa'
          ? 'لطفاً نام پزشک را حداقل به فارسی یا انگلیسی وارد کنید.'
          : 'Please enter the doctor name in English or Farsi.'
      );
      return;
    }

    if (password.length < 8) {
      setError(
        language === 'fa'
          ? 'کلمه عبور باید حداقل ۸ کاراکتر باشد.'
          : 'Password must be at least 8 characters long.'
      );
      return;
    }

    if (password !== confirmPassword) {
      setError(
        language === 'fa'
          ? 'کلمه عبور و تکرار آن یکسان نیستند.'
          : 'Password and confirmation do not match.'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await api.completeSetup({
        doctorNameEn: doctorNameEn.trim(),
        doctorNameFa: doctorNameFa.trim(),
        clinicNameEn: clinicNameEn.trim(),
        clinicNameFa: clinicNameFa.trim(),
        specialtyEn: specialtyEn.trim() || 'Orthopedic Surgery',
        specialtyFa: specialtyFa.trim() || 'جراحی و تخصص ارتوپدی',
        logoDataUrl,
        accentColor,
        email: email.trim(),
        password,
        loadDemoData,
      });

      applyBrandingUpdate(res.branding, true);
      onComplete(res.user);
    } catch (err: any) {
      setError(err.message || (language === 'fa' ? 'خطا در راه‌اندازی اولیه' : 'Setup failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900/90 flex items-center justify-center p-4 sm:p-6">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="bg-gradient-to-br from-slate-900 to-brand-950 p-6 text-white relative">
          <div className="absolute top-4 right-4 rtl:right-auto rtl:left-4">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'fa' : 'en')}
              className="flex items-center space-x-1 rtl:space-x-reverse px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs text-white transition border border-white/20"
            >
              <Languages className="w-3.5 h-3.5 text-brand-300" />
              <span>{language === 'en' ? 'فارسی' : 'English'}</span>
            </button>
          </div>

          <div className="flex items-center space-x-3 rtl:space-x-reverse">
            <div className="w-12 h-12 rounded-2xl bg-brand-500/20 border border-brand-400/30 flex items-center justify-center overflow-hidden shrink-0">
              {logoDataUrl ? (
                <img src={logoDataUrl} alt="Clinic Logo" className="w-full h-full object-cover" />
              ) : (
                <Stethoscope className="w-6 h-6 text-brand-300" />
              )}
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">{t('setup_title')}</h1>
              <p className="text-xs text-slate-300 mt-0.5">{t('setup_subtitle')}</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 text-xs">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center space-x-2 rtl:space-x-reverse">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Practice & Doctor Identity */}
          <div className="space-y-3">
            <div className="flex items-center space-x-1.5 rtl:space-x-reverse text-slate-800 font-bold text-xs uppercase tracking-wider border-b border-slate-100 pb-1.5">
              <Building2 className="w-3.5 h-3.5 text-brand-600" />
              <span>{t('setup_section_identity')}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('doctor_name_fa')}</label>
                <input
                  type="text"
                  dir="rtl"
                  value={doctorNameFa}
                  onChange={(e) => setDoctorNameFa(e.target.value)}
                  placeholder="مثال: دکتر محمد کریمی"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('doctor_name_en')}</label>
                <input
                  type="text"
                  dir="ltr"
                  value={doctorNameEn}
                  onChange={(e) => setDoctorNameEn(e.target.value)}
                  placeholder="e.g. Dr. Mohammad Karimi, MD"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('clinic_name_fa')}</label>
                <input
                  type="text"
                  dir="rtl"
                  value={clinicNameFa}
                  onChange={(e) => setClinicNameFa(e.target.value)}
                  placeholder="مثال: کلینیک تخصصی ارتوپدی مهر"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('clinic_name_en')}</label>
                <input
                  type="text"
                  dir="ltr"
                  value={clinicNameEn}
                  onChange={(e) => setClinicNameEn(e.target.value)}
                  placeholder="e.g. Mehr Surgical Clinic"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">{t('profession_label')}</label>
                <select
                  value={specialtyPreset}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSpecialtyPreset(id);
                    const found = MEDICAL_SPECIALTIES.find((s) => s.id === id);
                    if (found) {
                      setSpecialtyEn(found.en);
                      setSpecialtyFa(found.fa);
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-brand-500 outline-none"
                >
                  {MEDICAL_SPECIALTIES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {language === 'fa' ? `${s.fa} (${s.en})` : `${s.en} (${s.fa})`}
                    </option>
                  ))}
                  <option value="custom">{t('profession_custom')}</option>
                </select>
              </div>

              {specialtyPreset === 'custom' && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t('specialty_fa')}</label>
                    <input
                      type="text"
                      dir="rtl"
                      value={specialtyFa}
                      onChange={(e) => setSpecialtyFa(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t('specialty_en')}</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={specialtyEn}
                      onChange={(e) => setSpecialtyEn(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Section 2: Logo & Accent Theme */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">{t('clinic_logo_optional')}</label>
              <div className="flex items-center space-x-2 rtl:space-x-reverse">
                <label className="cursor-pointer px-3 py-2 rounded-lg border border-slate-300 hover:border-brand-500 bg-slate-50 hover:bg-brand-50/40 text-slate-700 font-medium flex items-center space-x-1.5 rtl:space-x-reverse transition">
                  <Upload className="w-3.5 h-3.5 text-brand-600" />
                  <span>{t('upload_logo')}</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoDataUrl(null)}
                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg border border-red-200 transition"
                    title={t('remove_logo')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">{t('accent_color')}</label>
              <div className="flex items-center flex-wrap gap-2">
                {(Object.keys(ACCENT_PALETTES) as AccentColor[]).map((colorKey) => {
                  const p = ACCENT_PALETTES[colorKey];
                  const selected = accentColor === colorKey;
                  return (
                    <button
                      key={colorKey}
                      type="button"
                      onClick={() => handleSelectColor(colorKey)}
                      className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
                        selected ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: p.swatch }}
                      title={language === 'fa' ? p.labelFa : p.labelEn}
                    >
                      {selected && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Section 3: Doctor Admin Account */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center space-x-1.5 rtl:space-x-reverse text-slate-800 font-bold text-xs uppercase tracking-wider border-b border-slate-100 pb-1.5">
              <UserIcon className="w-3.5 h-3.5 text-brand-600" />
              <span>{t('setup_section_account')}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('login_email')} *</label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 rtl:left-auto rtl:right-2.5 top-2.5" />
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="doctor@clinic.com"
                    className="w-full pl-8 rtl:pl-3 rtl:pr-8 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('login_password')} *</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 rtl:left-auto rtl:right-2.5 top-2.5" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 chars"
                    minLength={8}
                    className="w-full pl-8 rtl:pl-3 rtl:pr-8 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('confirm_new_password')} *</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 rtl:left-auto rtl:right-2.5 top-2.5" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    minLength={8}
                    className="w-full pl-8 rtl:pl-3 rtl:pr-8 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    required
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Optional Sample Data Toggle */}
          <label className="flex items-start space-x-2.5 rtl:space-x-reverse p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer hover:border-brand-300 transition">
            <input
              type="checkbox"
              checked={loadDemoData}
              onChange={(e) => setLoadDemoData(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded text-brand-600 focus:ring-brand-500"
            />
            <div>
              <div className="font-semibold text-slate-800 flex items-center space-x-1.5 rtl:space-x-reverse">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>{t('setup_load_demo_title')}</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">{t('setup_load_demo_desc')}</div>
            </div>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm rounded-xl shadow transition flex items-center justify-center space-x-2 rtl:space-x-reverse disabled:opacity-50"
          >
            <span>{saving ? t('saving') : t('setup_complete_btn')}</span>
            <ArrowRight className="w-4 h-4 rtl:rotate-180" />
          </button>

          <div className="pt-2 text-center text-[11px] text-slate-400">
            {language === 'fa' ? 'طراحی و توسعه توسط ' : 'Built by '}
            <span className="font-semibold text-slate-500">aminestman</span>
            {language === 'fa' ? ' و ' : ' & '}
            <span className="font-semibold text-slate-500">Antigravity</span>
          </div>
        </form>
      </div>
    </div>
  );
};
