import React, { useState, useEffect } from 'react';
import { DashboardStats, CalendarEvent, SurgeryHospitalStatus } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import { useBranding } from '../branding/context';
import {
  Calendar,
  Activity,
  Clock,
  AlertCircle,
  Plus,
  ArrowRight,
  CheckCircle2,
  Hourglass,
  MapPin,
  User,
  ShieldCheck,
  RotateCcw
} from 'lucide-react';

interface Props {
  onOpenNewAppointment: () => void;
  onOpenNewSurgery: () => void;
  onOpenNewPatient: () => void;
  onSelectEvent: (eventId: string) => void;
  onSelectPatient: (patientId: string) => void;
  onNavigateTab: (tab: string) => void;
}

export const DashboardPage: React.FC<Props> = ({
  onOpenNewAppointment,
  onOpenNewSurgery,
  onOpenNewPatient,
  onSelectEvent,
  onSelectPatient,
  onNavigateTab,
}) => {
  const { t, formatDate, formatTime, language } = useI18n();
  const { displayDoctorName, displayClinicName, displaySpecialty } = useBranding();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    try {
      const data = await api.getDashboardStats();
      setStats(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 10000);
    return () => clearInterval(interval);
  }, []);

  const getStatusText = (status: string) => {
    const key = `status_${status}` as any;
    return t(key) || status.replace('_', ' ');
  };

  const getHospitalStatusText = (status: string) => {
    const key = `hospital_status_${status}` as any;
    return t(key) || status.replace('_', ' ');
  };

  if (loading && !stats) {
    return <div className="p-8 text-center text-slate-500 text-sm">...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Action Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
              {formatDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </span>
            {displaySpecialty && (
              <span className="text-[11px] font-medium text-slate-500">
                {displayClinicName} • {displaySpecialty}
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {displayDoctorName
              ? `${t('welcome_doctor')} ${displayDoctorName}`
              : t('dashboard_title')}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {t('dashboard_subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onOpenNewPatient}
            className="px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition flex items-center space-x-1.5 rtl:space-x-reverse"
          >
            <User className="w-3.5 h-3.5" />
            <span>{t('btn_new_patient')}</span>
          </button>
          <button
            onClick={onOpenNewSurgery}
            className="px-3.5 py-2 text-xs font-semibold bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 rounded-xl transition flex items-center space-x-1.5 rtl:space-x-reverse"
          >
            <Activity className="w-3.5 h-3.5 text-purple-600" />
            <span>{t('btn_reserve_surgery')}</span>
          </button>
          <button
            onClick={onOpenNewAppointment}
            className="px-4 py-2 text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-xl shadow-xs transition flex items-center space-x-1.5 rtl:space-x-reverse"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('btn_book_consultation')}</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t('consultations_today')}</span>
            <div className="p-2 bg-blue-50 text-brand-600 rounded-xl">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline space-x-2 rtl:space-x-reverse">
            <span className="text-2xl font-bold text-slate-900">{stats?.todayConsultations ?? 0}</span>
            <span className="text-xs text-slate-400">{t('active_bookings')}</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t('surgeries_today')}</span>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline space-x-2 rtl:space-x-reverse">
            <span className="text-2xl font-bold text-purple-900">{stats?.todaySurgeries ?? 0}</span>
            <span className="text-xs text-slate-400">{t('cases')}</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t('pending_hospital_confirmations')}</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <Hourglass className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline space-x-2 rtl:space-x-reverse">
            <span className="text-2xl font-bold text-amber-700">{stats?.pendingHospitalConfirmationsCount ?? 0}</span>
            <span className="text-xs text-slate-400">{t('awaiting_hospital')}</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t('active_waiting_list')}</span>
            <div className="p-2 bg-rose-50 text-rose-600 rounded-xl">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline space-x-2 rtl:space-x-reverse">
            <span className="text-2xl font-bold text-rose-700">{stats?.activeWaitingListCount ?? 0}</span>
            <span className="text-xs text-slate-400">{t('priority_patients')}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Next Appointments Column (2 cols wide) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center space-x-2 rtl:space-x-reverse">
              <Clock className="w-4 h-4 text-brand-600" />
              <h2 className="font-bold text-sm text-slate-900">{t('upcoming_schedule')}</h2>
            </div>
            <button
              onClick={() => onNavigateTab('calendar')}
              className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center space-x-1 rtl:space-x-reverse"
            >
              <span>{t('full_calendar')}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {(!stats?.upcomingAppointments || stats.upcomingAppointments.length === 0) ? (
              <div className="p-8 text-center text-xs text-slate-400">{t('no_upcoming_today')}</div>
            ) : (
              stats.upcomingAppointments.map((app) => (
                <div
                  key={app.id}
                  onClick={() => onSelectEvent(app.id)}
                  className="p-4 hover:bg-slate-50/80 cursor-pointer transition flex items-center justify-between text-xs"
                >
                  <div className="flex items-start space-x-3 rtl:space-x-reverse">
                    <div className={`p-2 rounded-xl mt-0.5 ${app.event_type === 'surgery' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                      {app.event_type === 'surgery' ? <Activity className="w-4 h-4" /> : <Calendar className="w-4 h-4" />}
                    </div>

                    <div>
                      <div className="flex items-center space-x-2 rtl:space-x-reverse">
                        <span className="font-bold text-slate-900 text-sm">{app.patient_name}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                          app.event_type === 'surgery' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                        }`}>
                          {app.event_type === 'surgery' ? t('event_surgery') : t('event_consultation')}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          app.status === 'confirmed' ? 'bg-emerald-100 text-emerald-800' :
                          app.status === 'arrived' ? 'bg-indigo-100 text-indigo-800 font-bold' :
                          app.status === 'in_progress' ? 'bg-purple-100 text-purple-800 font-bold animate-pulse' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {getStatusText(app.status)}
                        </span>
                      </div>

                      <div className="text-slate-600 mt-1 flex items-center space-x-3 rtl:space-x-reverse text-[11px]">
                        <span>{app.event_type === 'surgery' ? app.procedure_name : app.appointment_type_name}</span>
                        <span>•</span>
                        <span className="flex items-center space-x-1 rtl:space-x-reverse">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          <span>{app.location_name}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right rtl:text-left">
                    <div className="font-bold text-slate-900 font-mono">
                      {formatTime(app.start_time)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {formatDate(app.start_time, { month: 'short', day: 'numeric' })}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Pending Surgery Hospital Confirmations & Urgent Queue */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="p-4 bg-purple-50/70 border-b border-purple-100 flex items-center justify-between">
              <div className="flex items-center space-x-2 rtl:space-x-reverse">
                <Activity className="w-4 h-4 text-purple-700" />
                <h3 className="font-bold text-xs text-purple-900">{t('hospital_surgery_confirmations')}</h3>
              </div>
              <button
                onClick={() => onNavigateTab('surgeries')}
                className="text-[11px] font-semibold text-purple-700 hover:underline"
              >
                {t('view_all')}
              </button>
            </div>

            <div className="divide-y divide-slate-100 p-2">
              {(!stats?.pendingHospitalConfirmations || stats.pendingHospitalConfirmations.length === 0) ? (
                <div className="p-4 text-center text-xs text-slate-400">{t('all_hospital_confirmed')}</div>
              ) : (
                stats.pendingHospitalConfirmations.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => onSelectEvent(s.id)}
                    className="p-3 hover:bg-purple-50/40 rounded-xl cursor-pointer transition text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{s.patient_name}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-800 capitalize">
                        {getHospitalStatusText(s.hospital_confirmation_status)}
                      </span>
                    </div>
                    <div className="text-slate-600 text-[11px] font-medium">{s.procedure_name}</div>
                    <div className="text-[11px] text-slate-400 flex items-center space-x-2 rtl:space-x-reverse">
                      <span>{s.hospital_name}</span>
                      <span>•</span>
                      <span>{formatDate(s.start_time, { month: 'short', day: 'numeric' })}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Security Guard Card */}
          <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-md space-y-3">
            <div className="flex items-center space-x-2 rtl:space-x-reverse text-brand-400 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>{t('security_guard_title')}</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {t('security_guard_desc')}
            </p>
            <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-[11px] text-slate-400">
              <span>{t('security_guard_footer1')}</span>
              <span>{t('security_guard_footer2')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
