import React, { useState, useEffect } from 'react';
import { Patient, User } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import { formatIssuingCountry } from '../data/referenceData';
import {
  X,
  User as UserIcon,
  Phone,
  Mail,
  Lock,
  Eye,
  ShieldAlert,
  Clock,
  MapPin,
  Plus
} from 'lucide-react';

interface Props {
  patientId: string | null;
  currentUser: User;
  onClose: () => void;
  onBookAppointment: (patientId: string) => void;
}

export const PatientDetailModal: React.FC<Props> = ({
  patientId,
  currentUser,
  onClose,
  onBookAppointment,
}) => {
  if (!patientId) return null;
  const { t, formatDate, formatTime, language } = useI18n();

  const [patient, setPatient] = useState<Patient | null>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [revealedNationalId, setRevealedNationalId] = useState<string | null>(null);
  const [decrypting, setDecrypting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canDecrypt = currentUser.permissions.includes('patients:decrypt_national_id');

  useEffect(() => {
    loadPatientData();
  }, [patientId]);

  const loadPatientData = async () => {
    try {
      const res = await api.getPatient(patientId);
      setPatient(res.patient);
      setAppointments(res.appointments);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRevealId = async () => {
    if (!canDecrypt) return;
    setDecrypting(true);
    setError(null);
    try {
      const res = await api.decryptNationalId(patientId);
      setRevealedNationalId(res.nationalId);
    } catch (err: any) {
      setError(err.message || 'Decryption failed');
    } finally {
      setDecrypting(false);
    }
  };

  if (!patient) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center space-x-3 rtl:space-x-reverse">
            <div className="w-10 h-10 rounded-full bg-brand-600 flex items-center justify-center font-bold text-white text-base">
              {patient.full_name.charAt(0)}
            </div>
            <div>
              <h3 className="font-bold text-base text-white">{patient.full_name}</h3>
              <p className="text-xs text-slate-400">
                {t('registered_date')}: {formatDate(patient.created_at)} • {t('jurisdiction')}: {formatIssuingCountry(patient.issuing_country, language)}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[85vh] overflow-y-auto text-xs">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center space-x-2 rtl:space-x-reverse">
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Demographic Grid */}
          <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <span className="text-slate-500 font-medium">{t('id_type')}:</span>
              <div className="font-semibold text-slate-800">{patient.id_type} ({formatIssuingCountry(patient.issuing_country, language)})</div>
            </div>

            {/* National Identifier Security Box */}
            <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
              <span className="text-slate-500 font-medium block mb-1">{t('national_id_encrypted')}:</span>
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-slate-900">
                  {revealedNationalId ? revealedNationalId : (patient.maskedNationalId || '••••••••')}
                </span>

                {revealedNationalId ? (
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {t('revealed_badge')}
                  </span>
                ) : canDecrypt ? (
                  <button
                    onClick={handleRevealId}
                    disabled={decrypting}
                    className="flex items-center space-x-1 rtl:space-x-reverse px-2 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 rounded text-[11px] font-medium border border-brand-200 transition"
                  >
                    <Eye className="w-3 h-3" />
                    <span>{decrypting ? '...' : t('reveal_id')}</span>
                  </button>
                ) : (
                  <span className="flex items-center space-x-1 rtl:space-x-reverse text-[11px] text-slate-400 bg-slate-100 px-2 py-1 rounded">
                    <Lock className="w-3 h-3" />
                    <span>{t('restricted_id')}</span>
                  </span>
                )}
              </div>
            </div>

            <div>
              <span className="text-slate-500 font-medium">{t('dob')}:</span>
              <div className="font-semibold text-slate-800 font-mono">{patient.date_of_birth ? formatDate(patient.date_of_birth) : '—'}</div>
            </div>
            <div>
              <span className="text-slate-500 font-medium">{t('phone')}:</span>
              <div className="font-semibold text-slate-800 font-mono">{patient.phone_number || '—'}</div>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500 font-medium">{t('email')}:</span>
              <div className="font-semibold text-slate-800 font-mono">{patient.email || '—'}</div>
            </div>

            {patient.notes && (
              <div className="col-span-2 pt-2 border-t border-slate-200">
                <span className="text-slate-500 font-medium">{t('admin_notes')}:</span>
                <p className="text-slate-700 mt-0.5">{patient.notes}</p>
              </div>
            )}
          </div>

          {/* Chronological History Across All Locations */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-bold text-sm text-slate-900">
                {t('history_across_locations')}
              </h4>
              <button
                onClick={() => {
                  onClose();
                  onBookAppointment(patient.id);
                }}
                className="px-3 py-1 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-lg shadow-sm flex items-center space-x-1 rtl:space-x-reverse transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('book_slot')}</span>
              </button>
            </div>

            {appointments.length === 0 ? (
              <div className="text-center py-6 bg-slate-50 rounded-xl text-slate-500">
                {t('no_history')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {appointments.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 bg-white border border-slate-200 rounded-xl hover:border-slate-300 transition flex items-start justify-between shadow-2xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2 rtl:space-x-reverse">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          a.event_type === 'surgery' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                        }`}>
                          {a.event_type === 'surgery' ? t('event_surgery') : t('event_consultation')}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {a.event_type === 'surgery' ? a.procedure_name : a.appointment_type_name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100">
                          {a.status}
                        </span>
                      </div>

                      <div className="flex items-center space-x-3 rtl:space-x-reverse text-slate-500 text-[11px]">
                        <span className="flex items-center space-x-1 rtl:space-x-reverse">
                          <MapPin className="w-3 h-3" />
                          <span>{a.location_name}</span>
                        </span>
                        <span className="flex items-center space-x-1 rtl:space-x-reverse font-mono">
                          <Clock className="w-3 h-3" />
                          <span>
                            {formatDate(a.start_time)} {formatTime(a.start_time)}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg"
            >
              {t('close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
