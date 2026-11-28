import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import { ACCENT_PALETTES, AccentColor, useBranding } from '../branding/context';
import { MEDICAL_SPECIALTIES, findSpecialtyPresetId } from '../data/referenceData';
import { X, Palette, Upload, Trash2, Check, CheckCircle2, AlertCircle } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const BrandingSettingsModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { t, language } = useI18n();
  const { branding, applyBrandingUpdate, previewAccentColor } = useBranding();

  const [doctorNameFa, setDoctorNameFa] = useState(branding.doctorNameFa);
  const [doctorNameEn, setDoctorNameEn] = useState(branding.doctorNameEn);
  const [clinicNameFa, setClinicNameFa] = useState(branding.clinicNameFa);
  const [clinicNameEn, setClinicNameEn] = useState(branding.clinicNameEn);
  const [specialtyPreset, setSpecialtyPreset] = useState(() =>
    findSpecialtyPresetId(branding.specialtyEn, branding.specialtyFa)
  );
  const [specialtyFa, setSpecialtyFa] = useState(branding.specialtyFa);
  const [specialtyEn, setSpecialtyEn] = useState(branding.specialtyEn);
  const [accentColor, setAccentColor] = useState<AccentColor>(branding.accentColor);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(branding.logoDataUrl);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDoctorNameFa(branding.doctorNameFa);
      setDoctorNameEn(branding.doctorNameEn);
      setClinicNameFa(branding.clinicNameFa);
      setClinicNameEn(branding.clinicNameEn);
      setSpecialtyPreset(findSpecialtyPresetId(branding.specialtyEn, branding.specialtyFa));
      setSpecialtyFa(branding.specialtyFa);
      setSpecialtyEn(branding.specialtyEn);
      setAccentColor(branding.accentColor);
      setLogoDataUrl(branding.logoDataUrl);
      setError(null);
      setSuccess(false);
    }
  }, [isOpen, branding]);

  if (!isOpen) return null;

  const handleClose = () => {
    // Revert live color preview if unsaved
    previewAccentColor(branding.accentColor);
    onClose();
  };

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
          ? 'نام پزشک نمی‌تواند در هر دو زبان خالی باشد.'
          : 'Doctor name cannot be empty in both languages.'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateBranding({
        doctorNameEn: doctorNameEn.trim(),
        doctorNameFa: doctorNameFa.trim(),
        clinicNameEn: clinicNameEn.trim(),
        clinicNameFa: clinicNameFa.trim(),
        specialtyEn: specialtyEn.trim(),
        specialtyFa: specialtyFa.trim(),
        logoDataUrl,
        accentColor,
      });

      applyBrandingUpdate(res.branding);
      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err: any) {
      setError(err.message || (language === 'fa' ? 'خطا در ذخیره تنظیمات' : 'Failed to update branding'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2 rtl:space-x-reverse">
            <Palette className="w-5 h-5 text-brand-400" />
            <h3 className="font-bold text-sm">{t('branding_settings_title')}</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs overflow-y-auto">
          {success ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center space-x-2 rtl:space-x-reverse">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span className="font-semibold">{t('branding_saved_success')}</span>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center space-x-2 rtl:space-x-reverse">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('doctor_name_fa')}</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={doctorNameFa}
                    onChange={(e) => setDoctorNameFa(e.target.value)}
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

              {/* Logo & Theme */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">{t('clinic_logo_optional')}</label>
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    {logoDataUrl && (
                      <img
                        src={logoDataUrl}
                        alt="Logo preview"
                        className="w-9 h-9 rounded-lg object-cover border border-slate-200"
                      />
                    )}
                    <label className="cursor-pointer px-3 py-2 rounded-lg border border-slate-300 hover:border-brand-500 bg-slate-50 text-slate-700 font-medium flex items-center space-x-1.5 rtl:space-x-reverse transition">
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

              <div className="flex items-center justify-end space-x-2 rtl:space-x-reverse pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-lg font-semibold shadow-xs transition"
                >
                  {saving ? t('saving') : t('save')}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
