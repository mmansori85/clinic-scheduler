import React, { useState, useEffect } from 'react';
import { WaitingListEntry, Patient, Location, AppointmentType } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import {
  ListOrdered,
  Plus,
  Calendar,
  XCircle,
  MapPin,
  X
} from 'lucide-react';

interface Props {
  onBookAppointmentForPatient: (patientId: string) => void;
}

export const WaitingListPage: React.FC<Props> = ({ onBookAppointmentForPatient }) => {
  const { t, formatDate } = useI18n();
  const [entries, setEntries] = useState<WaitingListEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('active');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [types, setTypes] = useState<AppointmentType[]>([]);

  const [newPatientId, setNewPatientId] = useState('');
  const [newTypeId, setNewTypeId] = useState('');
  const [newLocationId, setNewLocationId] = useState('');
  const [newPriority, setNewPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [newNotes, setNewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadEntries();
  }, [statusFilter]);

  const loadEntries = async () => {
    setLoading(true);
    try {
      const res = await api.getWaitingList(statusFilter);
      setEntries(res.entries);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = async () => {
    try {
      const [pRes, locRes, typeRes] = await Promise.all([
        api.getPatients({ limit: 100 }),
        api.getLocations(),
        api.getAppointmentTypes(),
      ]);
      setPatients(pRes.patients);
      setLocations(locRes.locations);
      setTypes(typeRes.appointmentTypes);
      setIsModalOpen(true);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatientId) return;

    setSubmitting(true);
    try {
      await api.createWaitingListEntry({
        patientId: newPatientId,
        appointmentTypeId: newTypeId || undefined,
        preferredLocationId: newLocationId || undefined,
        priority: newPriority,
        notes: newNotes || undefined,
      });
      setIsModalOpen(false);
      setNewPatientId('');
      setNewNotes('');
      loadEntries();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (id: string, status: 'fulfilled' | 'cancelled') => {
    try {
      await api.updateWaitingListEntry(id, { status });
      loadEntries();
    } catch (err) {
      console.error(err);
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'bg-red-100 text-red-800 border-red-300';
      case 'high':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'medium':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getPriorityText = (priority: string) => {
    const key = `priority_${priority}` as any;
    return t(key) || priority;
  };

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center space-x-3 rtl:space-x-reverse">
          <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
            <ListOrdered className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-base text-slate-900">{t('waiting_list_title')}</h2>
            <p className="text-xs text-slate-500">
              {t('waiting_list_subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 rtl:space-x-reverse">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 text-slate-700 outline-none"
          >
            <option value="active">{t('all')}</option>
            <option value="fulfilled">{t('status_completed')}</option>
            <option value="cancelled">{t('status_cancelled')}</option>
          </select>

          <button
            onClick={openAddModal}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center space-x-1.5 rtl:space-x-reverse"
          >
            <Plus className="w-4 h-4" />
            <span>{t('btn_add_waiting_list')}</span>
          </button>
        </div>
      </div>

      {/* List Container */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">...</div>
        ) : entries.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">—</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {entries.map((entry) => (
              <div key={entry.id} className="p-4 hover:bg-slate-50/70 transition flex items-center justify-between text-xs">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <span className="font-bold text-slate-900 text-sm">{entry.patient_name}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${getPriorityBadge(entry.priority)}`}>
                      {getPriorityText(entry.priority)}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatDate(entry.created_at)}
                    </span>
                  </div>

                  <div className="flex items-center space-x-3 rtl:space-x-reverse text-slate-600 text-[11px]">
                    {entry.appointment_type_name && (
                      <span>{t('seeking')}: <strong>{entry.appointment_type_name}</strong></span>
                    )}
                    {entry.preferred_location_name && (
                      <span className="flex items-center space-x-1 rtl:space-x-reverse">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        <span>{t('prefers')}: {entry.preferred_location_name}</span>
                      </span>
                    )}
                    {entry.patient_phone && (
                      <span className="font-mono">{entry.patient_phone}</span>
                    )}
                  </div>

                  {entry.notes && (
                    <div className="text-[11px] text-slate-500 italic mt-0.5">
                      "{entry.notes}"
                    </div>
                  )}
                </div>

                {entry.status === 'active' && (
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <button
                      onClick={() => {
                        onBookAppointmentForPatient(entry.patient_id);
                        handleUpdateStatus(entry.id, 'fulfilled');
                      }}
                      className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-lg shadow-2xs transition flex items-center space-x-1 rtl:space-x-reverse"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{t('book_slot_and_fulfill')}</span>
                    </button>
                    <button
                      onClick={() => handleUpdateStatus(entry.id, 'cancelled')}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg hover:bg-slate-100"
                      title={t('status_cancelled')}
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-semibold text-sm">{t('btn_add_waiting_list')}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('modal_select_patient')}</label>
                <select
                  value={newPatientId}
                  onChange={(e) => setNewPatientId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none"
                  required
                >
                  <option value="">-- {t('modal_select_patient')} --</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>{p.full_name} ({p.phone_number || '—'})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('modal_appointment_type')}</label>
                <select
                  value={newTypeId}
                  onChange={(e) => setNewTypeId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none"
                >
                  <option value="">{t('all')}</option>
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('modal_select_location')}</label>
                <select
                  value={newLocationId}
                  onChange={(e) => setNewLocationId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none"
                >
                  <option value="">{t('all')}</option>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('priority')}</label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none"
                >
                  <option value="urgent">{t('priority_urgent')}</option>
                  <option value="high">{t('priority_high')}</option>
                  <option value="medium">{t('priority_medium')}</option>
                  <option value="low">{t('priority_low')}</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('admin_notes')}</label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none"
                />
              </div>

              <div className="flex justify-end space-x-2 rtl:space-x-reverse pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow disabled:opacity-50"
                >
                  {submitting ? t('saving') : t('done')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
