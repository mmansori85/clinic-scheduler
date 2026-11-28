import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { SurgeryHospitalStatus } from '../types';
import { useI18n } from '../i18n/context';
import {
  Activity,
  Plus,
  MapPin,
  Clock
} from 'lucide-react';

interface Props {
  onSelectEvent: (eventId: string) => void;
  onNewSurgery: () => void;
}

export const SurgeriesPage: React.FC<Props> = ({ onSelectEvent, onNewSurgery }) => {
  const { t, formatDate, formatTime } = useI18n();
  const [surgeries, setSurgeries] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadSurgeries();
  }, [statusFilter]);

  const loadSurgeries = async () => {
    setLoading(true);
    try {
      const res = await api.getSurgeries({ status: statusFilter });
      setSurgeries(res.surgeries);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: SurgeryHospitalStatus) => {
    switch (status) {
      case 'confirmed':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'awaiting_confirmation':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'pending':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'rejected':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'not_required':
        return 'bg-slate-100 text-slate-700 border-slate-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getHospitalStatusText = (status: string) => {
    const key = `hospital_status_${status}` as any;
    return t(key) || status.replace('_', ' ');
  };

  return (
    <div className="space-y-4">
      {/* Header & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center space-x-3 rtl:space-x-reverse">
          <div className="p-2 bg-purple-100 text-purple-700 rounded-xl">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-base text-slate-900">{t('tab_surgeries')}</h2>
            <p className="text-xs text-slate-500">
              {t('dashboard_subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 rtl:space-x-reverse w-full sm:w-auto">
          {/* Status filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 text-slate-700 outline-none"
          >
            <option value="all">{t('all')}</option>
            <option value="pending">{t('hospital_status_pending')}</option>
            <option value="awaiting_confirmation">{t('hospital_status_awaiting_confirmation')}</option>
            <option value="confirmed">{t('hospital_status_confirmed')}</option>
            <option value="rejected">{t('hospital_status_rejected')}</option>
            <option value="not_required">{t('hospital_status_not_required')}</option>
          </select>

          <button
            onClick={onNewSurgery}
            className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center space-x-1.5 rtl:space-x-reverse shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t('btn_reserve_surgery')}</span>
          </button>
        </div>
      </div>

      {/* Surgeries Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left rtl:text-right text-xs text-slate-600">
            <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-6 py-3">{t('patient_name')}</th>
                <th className="px-6 py-3">{t('modal_procedure_name')}</th>
                <th className="px-6 py-3">{t('modal_hospital_location')}</th>
                <th className="px-6 py-3">{t('modal_date')}</th>
                <th className="px-6 py-3">{t('modal_hospital_confirmation_status')}</th>
                <th className="px-6 py-3 text-right rtl:text-left">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">...</td>
                </tr>
              ) : surgeries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">—</td>
                </tr>
              ) : (
                surgeries.map((s) => (
                  <tr
                    key={s.appointment_id}
                    onClick={() => onSelectEvent(s.appointment_id)}
                    className="hover:bg-purple-50/40 cursor-pointer transition"
                  >
                    <td className="px-6 py-3.5 font-bold text-slate-900">
                      {s.patient_name}
                      <span className="block text-[10px] text-slate-400 font-normal font-mono">
                        {s.patient_phone || '—'}
                      </span>
                    </td>

                    <td className="px-6 py-3.5">
                      <span className="font-semibold text-slate-800">{s.procedure_name}</span>
                      {s.hospital_reference && (
                        <span className="block text-[10px] font-mono text-purple-700">
                          #{s.hospital_reference}
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-3.5">
                      <div className="flex items-center space-x-1 rtl:space-x-reverse text-slate-800 font-medium">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{s.hospital_name}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 block">{s.hospital_address}</span>
                    </td>

                    <td className="px-6 py-3.5">
                      <div className="font-bold text-slate-900">
                        {formatDate(s.start_time, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {formatTime(s.start_time)} - {formatTime(s.end_time)}
                      </div>
                    </td>

                    <td className="px-6 py-3.5">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border capitalize ${getStatusBadge(s.hospital_confirmation_status)}`}>
                        {getHospitalStatusText(s.hospital_confirmation_status)}
                      </span>
                      {s.confirmation_notes && (
                        <span className="block text-[10px] text-slate-500 mt-1 truncate max-w-xs" title={s.confirmation_notes}>
                          {s.confirmation_notes}
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-3.5 text-right rtl:text-left">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(s.appointment_id);
                        }}
                        className="px-3 py-1 bg-white hover:bg-slate-100 text-slate-700 font-medium rounded-lg border border-slate-200 shadow-2xs transition"
                      >
                        {t('manage')}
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
