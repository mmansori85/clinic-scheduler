import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Patient, Location, AppointmentType } from '../types';
import { useI18n } from '../i18n/context';
import { X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { DatePicker } from './DatePicker';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialDate?: string;
  initialPatientId?: string;
}

export const NewAppointmentModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSuccess,
  initialDate,
  initialPatientId,
}) => {
  const { t, language, formatDate } = useI18n();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [types, setTypes] = useState<AppointmentType[]>([]);

  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState(initialPatientId || '');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [selectedTypeId, setSelectedTypeId] = useState('');

  const defaultDateStr = initialDate ? initialDate.split('T')[0] : new Date().toISOString().split('T')[0];
  const [date, setDate] = useState(defaultDateStr);
  const [time, setTime] = useState('10:00');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [notes, setNotes] = useState('');

  const [checkingConflict, setCheckingConflict] = useState(false);
  const [conflictResult, setConflictResult] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadMasterData();
    }
  }, [isOpen]);

  useEffect(() => {
    if (initialPatientId) {
      setSelectedPatientId(initialPatientId);
    }
  }, [initialPatientId]);

  const loadMasterData = async () => {
    try {
      const [locRes, typeRes, pRes] = await Promise.all([
        api.getLocations(),
        api.getAppointmentTypes(),
        api.getPatients({ limit: 50 }),
      ]);
      setLocations(locRes.locations.filter(l => l.is_active));
      setTypes(typeRes.appointmentTypes.filter(t => t.is_active));
      setPatients(pRes.patients);

      if (locRes.locations.length > 0 && !selectedLocationId) {
        setSelectedLocationId(locRes.locations[0].id);
      }
      if (typeRes.appointmentTypes.length > 0 && !selectedTypeId) {
        setSelectedTypeId(typeRes.appointmentTypes[0].id);
        setDurationMinutes(typeRes.appointmentTypes[0].default_duration_minutes);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleTypeChange = (typeId: string) => {
    setSelectedTypeId(typeId);
    const item = types.find(x => x.id === typeId);
    if (item) {
      setDurationMinutes(item.default_duration_minutes);
    }
  };

  const handleSearchPatient = async (query: string) => {
    setPatientSearch(query);
    if (query.trim().length > 1) {
      try {
        const res = await api.searchPatients(query);
        setPatients(res.results);
      } catch {
        // ignore
      }
    }
  };

  const checkSlotAvailability = async () => {
    if (!date || !time || !selectedLocationId) return;
    setCheckingConflict(true);
    setConflictResult(null);
    setError(null);

    const startDateTime = new Date(`${date}T${time}:00Z`);
    const endDateTime = new Date(startDateTime.getTime() + durationMinutes * 60000);

    try {
      const res = await api.checkAvailability({
        startTime: startDateTime.toISOString(),
        endTime: endDateTime.toISOString(),
        locationId: selectedLocationId,
      });
      setConflictResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCheckingConflict(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId || !selectedLocationId || !selectedTypeId) {
      setError(language === 'fa' ? 'لطفاً تمامی موارد ستاره‌دار را تکمیل نمایید.' : 'Please fill all required fields');
      return;
    }

    setSaving(true);
    setError(null);

    const startDateTime = new Date(`${date}T${time}:00Z`);
    const endDateTime = new Date(startDateTime.getTime() + durationMinutes * 60000);

    try {
      await api.createAppointment({
        patientId: selectedPatientId,
        locationId: selectedLocationId,
        appointmentTypeId: selectedTypeId,
        startTime: startDateTime.toISOString(),
        durationMinutes,
        endTime: endDateTime.toISOString(),
        notes,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || (language === 'fa' ? 'خطا در ثبت نوبت' : 'Failed to create appointment'));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-base">{t('modal_book_consultation')}</h3>
            <p className="text-xs text-slate-400">{t('surgeon_subtitle')}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[85vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg flex items-start space-x-2 rtl:space-x-reverse">
              <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Patient Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_select_patient')}</label>
            <input
              type="text"
              placeholder={t('search_patient_placeholder')}
              value={patientSearch}
              onChange={(e) => handleSearchPatient(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mb-2 focus:ring-2 focus:ring-brand-500 outline-none"
            />
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none bg-slate-50"
              required
            >
              <option value="">-- {t('modal_select_patient')} --</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.phone_number || '—'}) — ID: {p.maskedNationalId || '••••••••'}
                </option>
              ))}
            </select>
          </div>

          {/* Location */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_select_location')}</label>
            <select
              value={selectedLocationId}
              onChange={(e) => {
                setSelectedLocationId(e.target.value);
                setConflictResult(null);
              }}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
              required
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>

          {/* Appointment Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_appointment_type')}</label>
            <select
              value={selectedTypeId}
              onChange={(e) => handleTypeChange(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
              required
            >
              {types.map((tItem) => (
                <option key={tItem.id} value={tItem.id}>
                  {tItem.name} ({t('default_duration')}: {tItem.default_duration_minutes} {language === 'fa' ? 'دقیقه' : 'min'})
                </option>
              ))}
            </select>
          </div>

          {/* Date, Time & Duration */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_date')}</label>
              <DatePicker
                value={date}
                onChange={(val) => {
                  setDate(val);
                  setConflictResult(null);
                }}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_start_time')}</label>
              <input
                type="time"
                value={time}
                onChange={(e) => {
                  setTime(e.target.value);
                  setConflictResult(null);
                }}
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_duration_minutes')}</label>
              <input
                type="number"
                min="5"
                step="5"
                value={durationMinutes}
                onChange={(e) => {
                  setDurationMinutes(parseInt(e.target.value, 10) || 15);
                  setConflictResult(null);
                }}
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none font-mono"
                required
              />
            </div>
          </div>

          {/* Conflict check */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700">{t('modal_availability_check')}</span>
              <button
                type="button"
                onClick={checkSlotAvailability}
                disabled={checkingConflict}
                className="text-xs font-medium text-brand-600 hover:text-brand-700 underline"
              >
                {checkingConflict ? '...' : t('btn_check_conflict_now')}
              </button>
            </div>

            {conflictResult && (
              <div className={`p-2.5 rounded-lg text-xs ${conflictResult.valid ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
                {conflictResult.valid ? (
                  <div className="flex items-center space-x-1.5 rtl:space-x-reverse">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{t('slot_free_message')}</span>
                  </div>
                ) : (
                  <div className="flex items-start space-x-1.5 rtl:space-x-reverse">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <div>{conflictResult.error}</div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t('admin_notes')}</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
            />
          </div>

          <div className="flex justify-end space-x-3 rtl:space-x-reverse pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg shadow transition disabled:opacity-50"
            >
              {saving ? t('saving') : t('btn_confirm_booking')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
