import React, { useState, useEffect } from 'react';
import { Patient, User } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import { formatIssuingCountry } from '../data/referenceData';
import {
  Search,
  UserPlus,
  Lock,
  ChevronRight,
  ChevronLeft,
  AlertTriangle,
  Phone,
  Mail
} from 'lucide-react';

interface Props {
  currentUser: User;
  onSelectPatient: (patientId: string) => void;
  onOpenNewPatient: () => void;
  onBookAppointment: (patientId: string) => void;
}

export const PatientsPage: React.FC<Props> = ({
  currentUser,
  onSelectPatient,
  onOpenNewPatient,
  onBookAppointment,
}) => {
  const { t, formatDate, language } = useI18n();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  useEffect(() => {
    loadPatients();
  }, [search]);

  const loadPatients = async () => {
    setLoading(true);
    try {
      if (search.trim().length > 1) {
        const res = await api.searchPatients(search.trim());
        setPatients(res.results);

        const exact = res.results.find((p: any) => p.is_exact_id_match);
        if (exact) {
          setDuplicateWarning(
            language === 'fa'
              ? `بیماری با این کد ملی قبلاً در سامانه ثبت شده است: «${exact.full_name}»`
              : `Patient already exists in database with this National Identifier: "${exact.full_name}"`
          );
        } else {
          setDuplicateWarning(null);
        }
      } else {
        const res = await api.getPatients({ limit: 50 });
        setPatients(res.patients);
        setDuplicateWarning(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Actions Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 rtl:left-auto rtl:right-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search_patient_placeholder')}
            className="w-full pl-9 rtl:pl-3 rtl:pr-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none transition"
          />
        </div>

        <button
          onClick={onOpenNewPatient}
          className="w-full sm:w-auto px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center justify-center space-x-1.5 rtl:space-x-reverse"
        >
          <UserPlus className="w-4 h-4" />
          <span>{t('btn_register_patient')}</span>
        </button>
      </div>

      {duplicateWarning && (
        <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl flex items-center space-x-2 rtl:space-x-reverse">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{duplicateWarning}</span>
        </div>
      )}

      {/* Patients Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left rtl:text-right text-xs text-slate-600">
            <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-6 py-3">{t('patient_name')}</th>
                <th className="px-6 py-3">{t('national_id_encrypted')}</th>
                <th className="px-6 py-3">{t('contact_details')}</th>
                <th className="px-6 py-3">{t('dob')}</th>
                <th className="px-6 py-3 text-right rtl:text-left">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-400">...</td>
                </tr>
              ) : patients.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                    {language === 'fa' ? 'هیچ بیماری یافت نشد.' : 'No patients found.'}
                  </td>
                </tr>
              ) : (
                patients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-6 py-3.5 font-bold text-slate-900">
                      <button
                        onClick={() => onSelectPatient(p.id)}
                        className="hover:text-brand-600 transition flex items-center space-x-1.5 rtl:space-x-reverse"
                      >
                        <span>{p.full_name}</span>
                        {language === 'fa' ? (
                          <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </button>
                    </td>

                    <td className="px-6 py-3.5">
                      <div className="flex items-center space-x-1.5 rtl:space-x-reverse font-mono text-[11px] text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md w-fit">
                        <Lock className="w-3 h-3 text-slate-400" />
                        <span>{p.maskedNationalId || '••••••••'}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 mt-0.5 block">
                        {p.id_type} ({formatIssuingCountry(p.issuing_country, language)})
                      </span>
                    </td>

                    <td className="px-6 py-3.5 space-y-0.5">
                      {p.phone_number && (
                        <div className="flex items-center space-x-1 rtl:space-x-reverse text-slate-700 font-mono">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>{p.phone_number}</span>
                        </div>
                      )}
                      {p.email && (
                        <div className="flex items-center space-x-1 rtl:space-x-reverse text-slate-500 font-mono">
                          <Mail className="w-3 h-3 text-slate-400" />
                          <span>{p.email}</span>
                        </div>
                      )}
                    </td>

                    <td className="px-6 py-3.5 text-slate-700 font-mono">
                      {p.date_of_birth ? formatDate(p.date_of_birth) : '—'}
                    </td>

                    <td className="px-6 py-3.5 text-right rtl:text-left space-x-2 rtl:space-x-reverse">
                      <button
                        onClick={() => onBookAppointment(p.id)}
                        className="px-2.5 py-1 text-xs font-medium text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-lg transition"
                      >
                        {t('book_slot')}
                      </button>
                      <button
                        onClick={() => onSelectPatient(p.id)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
                      >
                        {t('view_details')}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
