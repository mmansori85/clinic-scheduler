import React, { useState } from 'react';
import { api } from '../services/api';
import { Patient } from '../types';
import { useI18n } from '../i18n/context';
import { useBranding } from '../branding/context';
import { ISSUING_COUNTRIES } from '../data/referenceData';
import { DatePicker } from './DatePicker';
import { X, UserPlus, AlertCircle } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newPatient: Patient) => void;
}

export const NewPatientModal: React.FC<Props> = ({ isOpen, onClose, onSuccess }) => {
  const { t, language } = useI18n();
  const { displayClinicName, displayDoctorName } = useBranding();
  const [nationalId, setNationalId] = useState('');
  const [idType, setIdType] = useState('National ID');
  const [selectedCountry, setSelectedCountry] = useState('Iran');
  const [customCountry, setCustomCountry] = useState('');
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nationalId.trim() || !fullName.trim()) {
      setError(language === 'fa' ? 'کد ملی و نام بیمار اجباری هستند.' : 'National Identifier and Full Name are mandatory');
      return;
    }

    setSaving(true);
    setError(null);

    const resolvedCountry =
      selectedCountry === '__other__' ? customCountry.trim() || 'Iran' : selectedCountry;

    try {
      const res = await api.createPatient({
        nationalId: nationalId.trim(),
        idType,
        issuingCountry: resolvedCountry,
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth || undefined,
        phoneNumber: phoneNumber || undefined,
        email: email || undefined,
        notes: notes || undefined,
      });

      setNationalId('');
      setFullName('');
      setDateOfBirth('');
      setPhoneNumber('');
      setEmail('');
      setNotes('');
      setSelectedCountry('Iran');
      setCustomCountry('');
      onSuccess(res.patient);
      onClose();
    } catch (err: any) {
      setError(err.message || (language === 'fa' ? 'خطا در ثبت بیمار' : 'Failed to register patient'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2 rtl:space-x-reverse">
            <UserPlus className="w-5 h-5 text-brand-400" />
            <div>
              <h3 className="font-semibold text-base">{t('btn_register_patient')}</h3>
              <p className="text-xs text-slate-400">{displayDoctorName || displayClinicName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[85vh] overflow-y-auto text-xs">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-start space-x-2 rtl:space-x-reverse">
              <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* National Identifier & Jurisdiction */}
          <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                {t('national_id')} *
              </label>
              <input
                type="text"
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder="001-234567-8"
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-mono outline-none"
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('issuing_country')}</label>
              <select
                value={selectedCountry}
                onChange={(e) => setSelectedCountry(e.target.value)}
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white outline-none"
              >
                {ISSUING_COUNTRIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {language === 'fa' ? c.labelFa : c.labelEn}
                  </option>
                ))}
                <option value="__other__">{t('country_other')}</option>
              </select>
              {selectedCountry === '__other__' && (
                <input
                  type="text"
                  value={customCountry}
                  onChange={(e) => setCustomCountry(e.target.value)}
                  placeholder={t('country_custom_placeholder')}
                  className="w-full mt-1.5 px-2 py-1.5 border border-slate-300 rounded-lg bg-white outline-none"
                  required
                />
              )}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">{t('patient_name')} *</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={language === 'fa' ? 'مثال: علیرضا محمدی' : 'e.g. Katherine Reynolds'}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('dob')}</label>
              <DatePicker
                value={dateOfBirth}
                onChange={(val) => setDateOfBirth(val)}
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('phone')}</label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+98 912 000 0000"
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">{t('email')}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="patient@example.com"
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none font-mono"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">{t('admin_notes')}</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none"
            />
          </div>

          <div className="flex justify-end space-x-2 rtl:space-x-reverse pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg shadow disabled:opacity-50"
            >
              {saving ? t('saving') : t('btn_register_patient')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
