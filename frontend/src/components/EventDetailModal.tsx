import React, { useState } from 'react';
import { CalendarEvent, AppointmentStatus, SurgeryHospitalStatus } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import { DatePicker } from './DatePicker';
import {
  X,
  Calendar,
  Clock,
  MapPin,
  User,
  Activity,
  AlertTriangle,
  RotateCcw,
  Trash2
} from 'lucide-react';

interface Props {
  event: CalendarEvent | null;
  onClose: () => void;
  onRefresh: () => void;
}

export const EventDetailModal: React.FC<Props> = ({ event, onClose, onRefresh }) => {
  if (!event) return null;
  const { t, formatDate, formatTime, language } = useI18n();

  const [mode, setMode] = useState<'view' | 'reschedule' | 'cancel'>('view');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Status updates
  const [status, setStatus] = useState<AppointmentStatus>(event.status);
  const [hospitalStatus, setHospitalStatus] = useState<SurgeryHospitalStatus>(
    event.surgery?.hospitalConfirmationStatus || 'pending'
  );
  const [confirmationNotes, setConfirmationNotes] = useState(event.surgery?.confirmationNotes || '');

  // Cancel form
  const [cancelReason, setCancelReason] = useState('');

  // Reschedule form
  const [reschedDate, setReschedDate] = useState(event.startTime.split('T')[0]);
  const [reschedTime, setReschedTime] = useState(event.startTime.split('T')[1].slice(0, 5));
  const [reschedDuration, setReschedDuration] = useState(
    Math.round((new Date(event.endTime).getTime() - new Date(event.startTime).getTime()) / 60000)
  );
  const [reschedReason, setReschedReason] = useState('');

  const handleUpdateStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      if (event.eventType === 'surgery') {
        await api.updateSurgery(event.id, {
          appointmentStatus: status,
          hospitalConfirmationStatus: hospitalStatus,
          confirmationNotes,
        });
      } else {
        await api.updateAppointment(event.id, { status });
      }
      onRefresh();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Update failed');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelReason.trim()) {
      setError(language === 'fa' ? 'لطفاً علت لغو نوبت را مرقوم فرمایید.' : 'Please provide a reason for cancellation');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await api.cancelAppointment(event.id, cancelReason);
      onRefresh();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to cancel appointment');
    } finally {
      setLoading(false);
    }
  };

  const handleReschedule = async () => {
    setLoading(true);
    setError(null);
    const newStart = new Date(`${reschedDate}T${reschedTime}:00Z`);
    const newEnd = new Date(newStart.getTime() + reschedDuration * 60000);

    try {
      await api.rescheduleAppointment(event.id, {
        newStartTime: newStart.toISOString(),
        newEndTime: newEnd.toISOString(),
        reason: reschedReason || (language === 'fa' ? 'درخواست تغییر زمان توسط بیمار یا مرکز' : 'Patient requested date change'),
      });
      onRefresh();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to reschedule appointment');
    } finally {
      setLoading(false);
    }
  };

  const isCancelledOrRescheduled = event.status === 'cancelled' || event.status === 'rescheduled';

  const getStatusText = (st: string) => {
    const key = `status_${st}` as any;
    return t(key) || st;
  };

  const getHospitalStatusText = (st: string) => {
    const key = `hospital_status_${st}` as any;
    return t(key) || st;
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
        {/* Header */}
        <div className={`px-6 py-4 text-white flex items-center justify-between ${event.eventType === 'surgery' ? 'bg-purple-900' : 'bg-slate-900'}`}>
          <div className="flex items-center space-x-2 rtl:space-x-reverse">
            {event.eventType === 'surgery' ? (
              <Activity className="w-5 h-5 text-purple-300" />
            ) : (
              <Calendar className="w-5 h-5 text-brand-300" />
            )}
            <div>
              <h3 className="font-semibold text-base">
                {event.eventType === 'surgery' ? (event.surgery?.procedureName || t('event_surgery')) : (event.appointmentTypeName || t('event_consultation'))}
              </h3>
              <p className="text-xs text-slate-300">{t('surgeon_subtitle')}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[85vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg flex items-start space-x-2 rtl:space-x-reverse">
              <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* VIEW MODE */}
          {mode === 'view' && (
            <>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs text-slate-700">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <User className="w-4 h-4 text-brand-600" />
                    <span className="font-bold text-sm text-slate-900">{event.patientName}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider ${
                    event.status === 'confirmed' ? 'bg-emerald-100 text-emerald-800' :
                    event.status === 'completed' ? 'bg-blue-100 text-blue-800' :
                    event.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                    event.status === 'rescheduled' ? 'bg-amber-100 text-amber-800' :
                    'bg-slate-200 text-slate-800'
                  }`}>
                    {getStatusText(event.status)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{event.locationName}</span>
                  </div>
                  <div className="flex items-center space-x-2 rtl:space-x-reverse font-mono">
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      {formatTime(event.startTime)} - {formatTime(event.endTime)} ({Math.round((new Date(event.endTime).getTime() - new Date(event.startTime).getTime()) / 60000)} {language === 'fa' ? 'دقیقه' : 'min'})
                    </span>
                  </div>
                </div>

                {event.notes && (
                  <div className="pt-2 text-slate-600 border-t border-slate-100">
                    <strong>{t('modal_event_notes')}:</strong> {event.notes}
                  </div>
                )}

                {event.cancellationReason && (
                  <div className="p-2 bg-red-50 text-red-700 rounded border border-red-200">
                    <strong>{t('modal_cancel_reason_label')}:</strong> {event.cancellationReason}
                  </div>
                )}
              </div>

              {/* Surgery hospital confirmation section */}
              {event.eventType === 'surgery' && event.surgery && (
                <div className="bg-purple-50 p-4 rounded-xl border border-purple-200 space-y-3">
                  <div className="font-semibold text-xs text-purple-900 flex items-center justify-between">
                    <span>{t('modal_hospital_confirmation_status')}</span>
                    <span className="text-[11px] font-mono text-purple-700">Ref: {event.surgery.hospitalReference || 'None'}</span>
                  </div>
                  <div>
                    <select
                      value={hospitalStatus}
                      onChange={(e) => setHospitalStatus(e.target.value as SurgeryHospitalStatus)}
                      disabled={isCancelledOrRescheduled}
                      className="w-full px-3 py-2 text-xs border border-purple-300 rounded-lg bg-white outline-none"
                    >
                      <option value="pending">{t('hospital_status_pending')}</option>
                      <option value="awaiting_confirmation">{t('hospital_status_awaiting_confirmation')}</option>
                      <option value="confirmed">{t('hospital_status_confirmed')}</option>
                      <option value="not_required">{t('hospital_status_not_required')}</option>
                      <option value="rejected">{t('hospital_status_rejected')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-purple-800 font-medium mb-1">{t('modal_confirmation_notes')}</label>
                    <input
                      type="text"
                      value={confirmationNotes}
                      onChange={(e) => setConfirmationNotes(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-purple-300 rounded-lg bg-white outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Status Update Dropdown */}
              {!isCancelledOrRescheduled && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{language === 'fa' ? 'وضعیت نوبت' : 'Appointment State'}</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-none"
                  >
                    <option value="scheduled">{t('status_scheduled')}</option>
                    <option value="confirmed">{t('status_confirmed')}</option>
                    <option value="arrived">{t('status_arrived')}</option>
                    <option value="in_progress">{t('status_in_progress')}</option>
                    <option value="completed">{t('status_completed')}</option>
                    <option value="no_show">{t('status_no_show')}</option>
                  </select>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                {!isCancelledOrRescheduled ? (
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <button
                      type="button"
                      onClick={() => setMode('reschedule')}
                      className="px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg transition flex items-center space-x-1 rtl:space-x-reverse"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t('btn_reschedule')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('cancel')}
                      className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-300 rounded-lg transition flex items-center space-x-1 rtl:space-x-reverse"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t('btn_cancel_booking')}</span>
                    </button>
                  </div>
                ) : <div />}

                <div className="flex space-x-2 rtl:space-x-reverse">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                  >
                    {t('close')}
                  </button>
                  {!isCancelledOrRescheduled && (
                    <button
                      type="button"
                      onClick={handleUpdateStatus}
                      disabled={loading}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg shadow transition disabled:opacity-50"
                    >
                      {loading ? t('saving') : t('save')}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {/* RESCHEDULE MODE */}
          {mode === 'reschedule' && (
            <div className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl">
                {t('modal_reschedule_desc')}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_reschedule_date')}</label>
                  <DatePicker
                    value={reschedDate}
                    onChange={(val) => setReschedDate(val)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_reschedule_time')}</label>
                  <input
                    type="time"
                    value={reschedTime}
                    onChange={(e) => setReschedTime(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none font-mono"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_reschedule_duration')}</label>
                <input
                  type="number"
                  step="5"
                  value={reschedDuration}
                  onChange={(e) => setReschedDuration(parseInt(e.target.value, 10) || 15)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none font-mono"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_reschedule_reason')}</label>
                <input
                  type="text"
                  value={reschedReason}
                  onChange={(e) => setReschedReason(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none"
                />
              </div>

              <div className="flex justify-end space-x-2 rtl:space-x-reverse pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleReschedule}
                  disabled={loading}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow"
                >
                  {loading ? t('saving') : t('btn_confirm_reschedule')}
                </button>
              </div>
            </div>
          )}

          {/* CANCEL MODE */}
          {mode === 'cancel' && (
            <div className="space-y-4">
              <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl">
                {t('modal_cancel_desc')}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('modal_cancel_reason_label')}</label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-none"
                  required
                />
              </div>

              <div className="flex justify-end space-x-2 rtl:space-x-reverse pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={loading}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg shadow"
                >
                  {loading ? t('saving') : t('btn_confirm_cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
