import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Patient, Location, SurgeryHospitalStatus } from '../types';
import { useI18n } from '../i18n/context';
import { X, Activity, AlertCircle, CheckCircle2 } from 'lucide-react';
import { DatePicker } from './DatePicker';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialDate?: string;
  initialPatientId?: string;
}

export const NewSurgeryModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSuccess,
  initialDate,
  initialPatientId,
}) => {
  const { t, language, formatDate } = useI18n();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [hospitals, setHospitals] = useState<Location[]>([]);

  const [selectedPatientId, setSelectedPatientId] = useState(initialPatientId || '');
  const [selectedHospitalId, setSelectedHospitalId] = useState('');
  const [procedureName, setProcedureName] = useState('');
  const [hospitalReference, setHospitalReference] = useState('');

  const defaultDateStr = initialDate ? initialDate.split('T')[0] : new Date().toISOString().split('T')[0];
  const [date, setDate] = useState(defaultDateStr);
  const [startTime, setStartTime] = useState('08:30');
  const [durationHours, setDurationHours] = useState(2.5);
  const [hospitalStatus, setHospitalStatus] = useState<SurgeryHospitalStatus>('pending');
  const [confirmationNotes, setConfirmationNotes] = useState('');
  const [notes, setNotes] = useState('');

  const [checkingConflict, setCheckingConflict] = useState(false);
  const [conflictResult, setConflictResult] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  useEffect(() => {
    if (initialPatientId) {
      setSelectedPatientId(initialPatientId);
    }
  }, [initialPatientId]);

  const loadData = async () => {
    try {
      const [locRes, pRes] = await Promise.all([
        api.getLocations(),
        api.getPatients({ limit: 50 }),
      ]);
      const hosp = locRes.locations.filter(l => l.type === 'hospital' && l.is_active);
      setHospitals(hosp);
      setPatients(pRes.patients);

      if (hosp.length > 0 && !selectedHospitalId) {
        setSelectedHospitalId(hosp[0].id);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const checkConflict = async () => {
    if (!date || !startTime || !selectedHospitalId) return;
    setCheckingConflict(true);
    setConflictResult(null);

    const start = new Date(`${date}T${startTime}:00Z`);
    const end = new Date(start.getTime() + durationHours * 3600000);

    try {
      const res = await api.checkAvailability({
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        locationId: selectedHospitalId,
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
    if (!selectedPatientId || !selectedHospitalId || !procedureName) {
      setError(language === 'fa' ? 'لطفاً تمامی موارد ستاره‌دار را تکمیل فرمایید.' : 'Please complete all required fields');
      return;
    }

    setSaving(true);
    setError(null);

    const start = new Date(`${date}T${startTime}:00Z`);
    const end = new Date(start.getTime() + durationHours * 3600000);

    try {
      await api.createSurgery({
        patientId: selectedPatientId,
        locationId: selectedHospitalId,
        procedureName,
        hospitalReference: hospitalReference || undefined,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        hospitalConfirmationStatus: hospitalStatus,
        confirmationNotes: confirmationNotes || undefined,
        notes: notes || undefined,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || (language === 'fa' ? 'خطا در ثبت جراحی' : 'Failed to create surgery reservation'));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
        <div className="px-6 py-4 bg-purple-950 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5 rtl:space-x-reverse">
            <div className="p-1.5 bg-purple-800 rounded-lg">
              <Activity className="w-5 h-5 text-purple-200" />
            </div>
            <div>
              <h3 className="font-semibold text-base">{t('modal_new_surgery')}</h3>
              <p className="text-xs text-purple-300">{t('surgeon_subtitle')}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-purple-300 hover:text-white">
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

          <div>
            <label className="block font-semibold text-slate-700 mb-1">{t('modal_select_surgical_patient')}</label>
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none bg-slate-50"
              required
            >
              <option value="">-- {t('modal_select_patient')} --</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.phone_number || '—'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">{t('modal_hospital_location')}</label>
            <select
              value={selectedHospitalId}
              onChange={(e) => {
                setSelectedHospitalId(e.target.value);
                setConflictResult(null);
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none"
              required
            >
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} — {h.address}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('modal_procedure_name')}</label>
              <input
                type="text"
                value={procedureName}
                onChange={(e) => setProcedureName(e.target.value)}
                placeholder={language === 'fa' ? 'مثال: تعویض کامل مفصل زانو (TKA)' : 'e.g. Total Knee Arthroplasty'}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('modal_hospital_reference')}</label>
              <input
                type="text"
                value={hospitalReference}
                onChange={(e) => setHospitalReference(e.target.value)}
                placeholder="OR-CASE-904"
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('modal_surgery_date')}</label>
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
              <label className="block font-semibold text-slate-700 mb-1">{t('modal_start_time')}</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setConflictResult(null);
                }}
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg outline-none font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('modal_estimated_hours')}</label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                max="10"
                value={durationHours}
                onChange={(e) => {
                  setDurationHours(parseFloat(e.target.value) || 1);
                  setConflictResult(null);
                }}
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg outline-none font-mono"
                required
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">{t('modal_hospital_confirmation_status')}</label>
            <select
              value={hospitalStatus}
              onChange={(e) => setHospitalStatus(e.target.value as SurgeryHospitalStatus)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none"
            >
              <option value="pending">{t('hospital_status_pending')}</option>
              <option value="awaiting_confirmation">{t('hospital_status_awaiting_confirmation')}</option>
              <option value="confirmed">{t('hospital_status_confirmed')}</option>
              <option value="not_required">{t('hospital_status_not_required')}</option>
              <option value="rejected">{t('hospital_status_rejected')}</option>
            </select>
          </div>

          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-slate-700">{t('modal_availability_check')}</span>
              <button
                type="button"
                onClick={checkConflict}
                disabled={checkingConflict}
                className="font-medium text-purple-600 hover:text-purple-700 underline"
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
            <label className="block font-semibold text-slate-700 mb-1">{t('modal_confirmation_notes')}</label>
            <input
              type="text"
              value={confirmationNotes}
              onChange={(e) => setConfirmationNotes(e.target.value)}
              placeholder={language === 'fa' ? 'مثال: فکس پرونده ارسال گردید، هماهنگ‌شده با سرپرستار اتاق عمل' : 'e.g. Fax sent to surgical coordinator'}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none"
            />
          </div>

          <div className="flex justify-end space-x-3 rtl:space-x-reverse pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-lg shadow transition disabled:opacity-50"
            >
              {saving ? t('saving') : t('btn_create_surgery')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
