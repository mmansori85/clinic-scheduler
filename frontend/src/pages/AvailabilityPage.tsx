import React, { useState, useEffect } from 'react';
import { AvailabilityRule, AvailabilityException, Location, User } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import { DatePicker } from '../components/DatePicker';
import {
  CalendarDays,
  Plus,
  Trash2,
  MapPin,
  AlertOctagon,
  X
} from 'lucide-react';

interface Props {
  currentUser: User;
}

export const AvailabilityPage: React.FC<Props> = ({ currentUser }) => {
  const { t, formatDate, language } = useI18n();
  const [rules, setRules] = useState<AvailabilityRule[]>([]);
  const [exceptions, setExceptions] = useState<AvailabilityException[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(false);

  // New rule modal
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [newRuleLoc, setNewRuleLoc] = useState('');
  const [newRuleDay, setNewRuleDay] = useState(1);
  const [newRuleStart, setNewRuleStart] = useState('08:30');
  const [newRuleEnd, setNewRuleEnd] = useState('16:30');

  // New exception modal
  const [isExceptionModalOpen, setIsExceptionModalOpen] = useState(false);
  const [newExLoc, setNewExLoc] = useState<string>('');
  const [newExDate, setNewExDate] = useState('');
  const [newExStartTime, setNewExStartTime] = useState('08:00');
  const [newExEndTime, setNewExEndTime] = useState('18:00');
  const [newExBlocked, setNewExBlocked] = useState(true);
  const [newExReason, setNewExReason] = useState('');

  const canManage = currentUser.permissions.includes('availability:manage');

  const daysList = [
    t('day_sunday'),
    t('day_monday'),
    t('day_tuesday'),
    t('day_wednesday'),
    t('day_thursday'),
    t('day_friday'),
    t('day_saturday'),
  ];

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rRes, eRes, lRes] = await Promise.all([
        api.getAvailabilityRules(),
        api.getAvailabilityExceptions(),
        api.getLocations(),
      ]);
      setRules(rRes.rules);
      setExceptions(eRes.exceptions);
      setLocations(lRes.locations);
      if (lRes.locations.length > 0) {
        setNewRuleLoc(lRes.locations[0].id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAvailabilityRule({
        locationId: newRuleLoc,
        dayOfWeek: newRuleDay,
        startTime: `${newRuleStart}:00`,
        endTime: `${newRuleEnd}:00`,
      });
      setIsRuleModalOpen(false);
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteRule = async (id: string) => {
    if (!confirm(language === 'fa' ? 'آیا از حذف این بازه اطمینان دارید؟' : 'Are you sure you want to delete this availability rule?')) return;
    try {
      await api.deleteAvailabilityRule(id);
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCreateException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExDate || !newExReason) return;
    try {
      const start = new Date(`${newExDate}T${newExStartTime}:00Z`);
      const end = new Date(`${newExDate}T${newExEndTime}:00Z`);

      await api.createAvailabilityException({
        locationId: newExLoc || null,
        startDatetime: start.toISOString(),
        endDatetime: end.toISOString(),
        isBlocked: newExBlocked,
        reason: newExReason,
      });
      setIsExceptionModalOpen(false);
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteException = async (id: string) => {
    if (!confirm(language === 'fa' ? 'آیا از حذف این استثنا اطمینان دارید؟' : 'Delete this exception?')) return;
    try {
      await api.deleteAvailabilityException(id);
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
        <h2 className="font-bold text-base text-slate-900">{t('avail_title')}</h2>
        <p className="text-xs text-slate-500 mt-1">
          {t('avail_subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Weekly Rules Column */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2 rtl:space-x-reverse">
              <CalendarDays className="w-4 h-4 text-brand-600" />
              <h3 className="font-bold text-sm text-slate-900">{t('weekly_operating_windows')}</h3>
            </div>
            {canManage && (
              <button
                onClick={() => setIsRuleModalOpen(true)}
                className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-lg shadow-2xs flex items-center space-x-1 rtl:space-x-reverse"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('btn_add_window')}</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {rules.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400">—</div>
            ) : (
              rules.map((rule) => (
                <div key={rule.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-slate-900 flex items-center space-x-2 rtl:space-x-reverse">
                      <span className="w-20 text-brand-700">{daysList[rule.day_of_week]}</span>
                      <span className="font-mono text-slate-700">{rule.start_time.slice(0, 5)} - {rule.end_time.slice(0, 5)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center space-x-1 rtl:space-x-reverse mt-0.5">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      <span>{rule.location_name}</span>
                    </div>
                  </div>

                  {canManage && (
                    <button
                      onClick={() => handleDeleteRule(rule.id)}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg hover:bg-slate-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Date Exceptions Column */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2 rtl:space-x-reverse">
              <AlertOctagon className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-sm text-slate-900">{t('date_exceptions')}</h3>
            </div>
            {canManage && (
              <button
                onClick={() => setIsExceptionModalOpen(true)}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg shadow-2xs flex items-center space-x-1 rtl:space-x-reverse"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('btn_add_exception')}</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {exceptions.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400">—</div>
            ) : (
              exceptions.map((ex) => (
                <div key={ex.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <div className="flex items-center space-x-2 rtl:space-x-reverse">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        ex.is_blocked ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {ex.is_blocked ? (language === 'fa' ? 'مسدود / مرخصی' : 'Blocked / Off') : (language === 'fa' ? 'ساعت فوق‌العاده' : 'Extra Slot')}
                      </span>
                      <span className="font-bold text-slate-900">{ex.reason}</span>
                    </div>

                    <div className="text-[11px] text-slate-600 mt-1 flex items-center space-x-2 rtl:space-x-reverse font-mono">
                      <span>{formatDate(ex.start_datetime)}</span>
                      <span>•</span>
                      <span>{new Date(ex.start_datetime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {new Date(ex.end_datetime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>

                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {t('scope')}: {ex.location_name ? ex.location_name : t('surgeon_wide')}
                    </div>
                  </div>

                  {canManage && (
                    <button
                      onClick={() => handleDeleteException(ex.id)}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg hover:bg-slate-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Add Rule Modal */}
      {isRuleModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900">{t('btn_add_window')}</h3>
            <form onSubmit={handleCreateRule} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">{language === 'fa' ? 'روز هفته' : 'Day of Week'}</label>
                <select
                  value={newRuleDay}
                  onChange={(e) => setNewRuleDay(parseInt(e.target.value, 10))}
                  className="w-full px-3 py-1.5 border rounded-lg outline-none"
                >
                  {daysList.map((d, i) => (
                    <option key={i} value={i}>{d}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">{t('modal_select_location')}</label>
                <select
                  value={newRuleLoc}
                  onChange={(e) => setNewRuleLoc(e.target.value)}
                  className="w-full px-3 py-1.5 border rounded-lg outline-none"
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">{t('modal_start_time')}</label>
                  <input
                    type="time"
                    value={newRuleStart}
                    onChange={(e) => setNewRuleStart(e.target.value)}
                    className="w-full px-2 py-1.5 border rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{language === 'fa' ? 'ساعت پایان' : 'End Time'}</label>
                  <input
                    type="time"
                    value={newRuleEnd}
                    onChange={(e) => setNewRuleEnd(e.target.value)}
                    className="w-full px-2 py-1.5 border rounded-lg"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 rtl:space-x-reverse pt-3 border-t">
                <button type="button" onClick={() => setIsRuleModalOpen(false)} className="px-3 py-1.5 text-slate-600">{t('cancel')}</button>
                <button type="submit" className="px-4 py-1.5 bg-brand-600 text-white font-semibold rounded-lg">{t('done')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Exception Modal */}
      {isExceptionModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900">{t('btn_add_exception')}</h3>
            <form onSubmit={handleCreateException} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">{language === 'fa' ? 'عنوان و دلیل *' : 'Reason *'}</label>
                <input
                  type="text"
                  value={newExReason}
                  onChange={(e) => setNewExReason(e.target.value)}
                  placeholder={language === 'fa' ? 'مثال: کنفرانس جراحی، تعطیلات' : 'Annual Conference, Holiday'}
                  className="w-full px-3 py-1.5 border rounded-lg outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">{t('scope')}</label>
                <select
                  value={newExLoc}
                  onChange={(e) => setNewExLoc(e.target.value)}
                  className="w-full px-3 py-1.5 border rounded-lg outline-none"
                >
                  <option value="">{t('surgeon_wide')}</option>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">{t('modal_date')}</label>
                <DatePicker
                  value={newExDate}
                  onChange={(val) => setNewExDate(val)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">{t('modal_start_time')}</label>
                  <input
                    type="time"
                    value={newExStartTime}
                    onChange={(e) => setNewExStartTime(e.target.value)}
                    className="w-full px-2 py-1.5 border rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{language === 'fa' ? 'ساعت پایان' : 'End Time'}</label>
                  <input
                    type="time"
                    value={newExEndTime}
                    onChange={(e) => setNewExEndTime(e.target.value)}
                    className="w-full px-2 py-1.5 border rounded-lg"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 rtl:space-x-reverse pt-3 border-t">
                <button type="button" onClick={() => setIsExceptionModalOpen(false)} className="px-3 py-1.5 text-slate-600">{t('cancel')}</button>
                <button type="submit" className="px-4 py-1.5 bg-amber-600 text-white font-semibold rounded-lg">{t('done')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
