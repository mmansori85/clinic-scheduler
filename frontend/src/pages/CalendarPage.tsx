import React, { useState, useEffect } from 'react';
import { CalendarEvent, Location } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Activity,
  MapPin,
  Clock,
  CalendarDays
} from 'lucide-react';

interface Props {
  onSelectEvent: (eventId: string) => void;
  onNewAppointment: (date?: string) => void;
  onNewSurgery: (date?: string) => void;
}

type ViewMode = 'day' | 'week' | 'month' | 'agenda';

export const CalendarPage: React.FC<Props> = ({
  onSelectEvent,
  onNewAppointment,
  onNewSurgery,
}) => {
  const { t, formatDate, formatTime, calendarType, getSolarHijriDateParts, language, direction } = useI18n();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState('all');
  const [selectedEventType, setSelectedEventType] = useState('all');
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadLocations();
  }, []);

  useEffect(() => {
    loadEvents();
  }, [currentDate, selectedLocation, selectedEventType, viewMode, calendarType]);

  const loadLocations = async () => {
    try {
      const res = await api.getLocations();
      setLocations(res.locations);
    } catch {
      // ignore
    }
  };

  const isSameDay = (d1: Date, d2: Date) => {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };

  const loadEvents = async () => {
    setLoading(true);
    try {
      let from: Date;
      let to: Date;

      if (viewMode === 'day') {
        from = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate(), 0, 0, 0);
        to = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate(), 23, 59, 59);
      } else if (viewMode === 'week') {
        const day = currentDate.getDay(); // 0: Sun ... 6: Sat
        const diff = day === 6 ? 0 : -(day + 1);
        from = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() + diff, 0, 0, 0);
        to = new Date(from.getTime() + 6 * 24 * 3600000 + 23 * 3600000 + 59 * 60000);
      } else {
        // month or agenda view
        from = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
        to = new Date(currentDate.getFullYear(), currentDate.getMonth() + 2, 0);
      }

      const res = await api.getCalendarEvents({
        from: from.toISOString(),
        to: to.toISOString(),
        locationId: selectedLocation,
        eventType: selectedEventType,
      });

      setEvents(res.events);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const navigateDate = (delta: number) => {
    const next = new Date(currentDate);
    if (viewMode === 'day') {
      next.setDate(next.getDate() + delta);
    } else if (viewMode === 'week') {
      next.setDate(next.getDate() + delta * 7);
    } else {
      // Month navigation
      if (calendarType === 'persian') {
        next.setDate(next.getDate() + delta * 30);
      } else {
        next.setMonth(next.getMonth() + delta);
      }
    }
    setCurrentDate(next);
  };

  // Week days always starting with Saturday (0: Sat, 1: Sun, ..., 6: Fri)
  const getWeekDays = () => {
    const day = currentDate.getDay();
    const diff = day === 6 ? 0 : -(day + 1);
    const startOfWeek = new Date(currentDate);
    startOfWeek.setDate(currentDate.getDate() + diff);
    startOfWeek.setHours(0, 0, 0, 0);

    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      days.push(d);
    }
    return days;
  };

  const weekDays = getWeekDays();

  // Month grid cells starting with Saturday
  const getMonthCells = () => {
    let firstOfMonth: Date;
    let currentMonthVal: number;

    if (calendarType === 'persian') {
      const parts = getSolarHijriDateParts(currentDate);
      firstOfMonth = new Date(currentDate);
      firstOfMonth.setDate(currentDate.getDate() - (parts.day - 1));
      currentMonthVal = parts.month;
    } else {
      firstOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      currentMonthVal = currentDate.getMonth();
    }

    const dayOfWeek = firstOfMonth.getDay();
    const diffToSat = dayOfWeek === 6 ? 0 : -(dayOfWeek + 1);
    const gridStart = new Date(firstOfMonth);
    gridStart.setDate(firstOfMonth.getDate() + diffToSat);
    gridStart.setHours(0, 0, 0, 0);

    const cells: { date: Date; isCurrentMonth: boolean }[] = [];
    for (let i = 0; i < 35; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);

      let isCurrentMonth = false;
      if (calendarType === 'persian') {
        const p = getSolarHijriDateParts(d);
        isCurrentMonth = p.month === currentMonthVal;
      } else {
        isCurrentMonth = d.getMonth() === currentMonthVal;
      }

      cells.push({ date: d, isCurrentMonth });
    }
    return cells;
  };

  const weekDayLabels = [
    { key: 'weekday_sat', short: t('weekday_sat'), full: t('weekday_saturday'), isWeekend: false },
    { key: 'weekday_sun', short: t('weekday_sun'), full: t('weekday_sunday'), isWeekend: false },
    { key: 'weekday_mon', short: t('weekday_mon'), full: t('weekday_monday'), isWeekend: false },
    { key: 'weekday_tue', short: t('weekday_tue'), full: t('weekday_tuesday'), isWeekend: false },
    { key: 'weekday_wed', short: t('weekday_wed'), full: t('weekday_wednesday'), isWeekend: false },
    { key: 'weekday_thu', short: t('weekday_thu'), full: t('weekday_thursday'), isWeekend: false },
    { key: 'weekday_fri', short: t('weekday_fri'), full: t('weekday_friday'), isWeekend: true },
  ];

  const getStatusText = (status: string) => {
    const key = `status_${status}` as any;
    return t(key) || status.replace('_', ' ');
  };

  const getHospitalStatusText = (status: string) => {
    const key = `hospital_status_${status}` as any;
    return t(key) || status.replace('_', ' ');
  };

  return (
    <div className="space-y-4">
      {/* Top Controls Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        {/* Date Navigator */}
        <div className="flex items-center space-x-2 rtl:space-x-reverse">
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => navigateDate(-1)}
              className="p-1.5 hover:bg-white rounded-lg text-slate-600 transition"
              title="Previous"
            >
              <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
            </button>
            <button
              onClick={() => setCurrentDate(new Date())}
              className="px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-white rounded-lg transition"
            >
              {t('today')}
            </button>
            <button
              onClick={() => navigateDate(1)}
              className="p-1.5 hover:bg-white rounded-lg text-slate-600 transition"
              title="Next"
            >
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>

          <div className="flex items-center space-x-2 rtl:space-x-reverse mx-2">
            <span className="font-bold text-sm text-slate-900">
              {viewMode === 'day'
                ? formatDate(currentDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
                : viewMode === 'week'
                ? `${formatDate(weekDays[0], { month: 'short', day: 'numeric' })} – ${formatDate(weekDays[6], { month: 'short', day: 'numeric', year: 'numeric' })}`
                : formatDate(currentDate, { month: 'long', year: 'numeric' })}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
              {calendarType === 'persian' ? (language === 'fa' ? 'هجری خورشیدی' : 'Solar Hijri') : (language === 'fa' ? 'میلادی' : 'Gregorian')}
            </span>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600">
          {(['day', 'week', 'month', 'agenda'] as ViewMode[]).map((mode) => {
            const key = `cal_view_${mode}` as any;
            return (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1.5 rounded-lg capitalize transition ${
                  viewMode === mode
                    ? 'bg-white text-slate-900 font-bold shadow-2xs'
                    : 'hover:text-slate-900'
                }`}
              >
                {t(key)}
              </button>
            );
          })}
        </div>

        {/* Filters & Actions */}
        <div className="flex items-center space-x-2 rtl:space-x-reverse">
          <select
            value={selectedLocation}
            onChange={(e) => setSelectedLocation(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 text-slate-700 outline-none"
          >
            <option value="all">{t('cal_all_locations')}</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>

          <select
            value={selectedEventType}
            onChange={(e) => setSelectedEventType(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 text-slate-700 outline-none"
          >
            <option value="all">{t('cal_all_types')}</option>
            <option value="consultation">{t('cal_consultations_only')}</option>
            <option value="surgery">{t('cal_surgeries_only')}</option>
          </select>

          <button
            onClick={() => onNewAppointment(currentDate.toISOString())}
            className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center space-x-1 rtl:space-x-reverse"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('event_consultation')}</span>
          </button>
          <button
            onClick={() => onNewSurgery(currentDate.toISOString())}
            className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center space-x-1 rtl:space-x-reverse"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{t('event_surgery')}</span>
          </button>
        </div>
      </div>

      {/* Main Calendar View Area */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden min-h-[600px]">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">...</div>
        ) : viewMode === 'week' ? (
          /* WEEK VIEW - 7 Columns starting on Saturday (شنبه) */
          <div className="grid grid-cols-7 divide-x rtl:divide-x-reverse divide-slate-100 min-h-[600px]">
            {weekDays.map((date, idx) => {
              const isToday = isSameDay(date, new Date());
              const dayEvents = events.filter((e) => isSameDay(date, new Date(e.startTime)));
              const isFridayWeekend = date.getDay() === 5; // Friday is weekend in Iran/Solar Hijri

              return (
                <div key={idx} className="flex flex-col">
                  {/* Day Header */}
                  <div
                    className={`p-3 text-center border-b border-slate-100 ${
                      isToday
                        ? 'bg-brand-50/60'
                        : isFridayWeekend
                        ? 'bg-rose-50/30'
                        : 'bg-slate-50/40'
                    }`}
                  >
                    <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center justify-center space-x-1 rtl:space-x-reverse">
                      <span>{formatDate(date, { weekday: 'short' })}</span>
                      {isFridayWeekend && (
                        <span className="text-[9px] text-rose-500 font-normal">({t('weekend')})</span>
                      )}
                    </div>
                    <div
                      className={`text-base font-bold mt-0.5 inline-block w-7 h-7 rounded-full leading-7 ${
                        isToday ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-900'
                      }`}
                    >
                      {formatDate(date, { day: 'numeric' })}
                    </div>
                  </div>

                  {/* Day Events Column */}
                  <div className="p-2 space-y-2 flex-1">
                    {dayEvents.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-[11px] text-slate-300 py-12">
                        —
                      </div>
                    ) : (
                      dayEvents.map((e) => (
                        <div
                          key={e.id}
                          onClick={() => onSelectEvent(e.id)}
                          className={`p-2.5 rounded-xl border cursor-pointer transition hover:shadow-md text-xs relative overflow-hidden ${
                            e.eventType === 'surgery'
                              ? 'bg-purple-50/70 border-purple-200 hover:border-purple-400'
                              : 'bg-white border-slate-200 hover:border-brand-400'
                          } ${e.status === 'cancelled' ? 'opacity-50 line-through' : ''}`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider ${
                                e.eventType === 'surgery'
                                  ? 'bg-purple-200 text-purple-900'
                                  : 'bg-brand-100 text-brand-900'
                              }`}
                            >
                              {e.eventType === 'surgery' ? t('event_surgery') : t('event_consultation')}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {formatTime(e.startTime)}
                            </span>
                          </div>

                          <div className="font-bold text-slate-900 leading-tight">
                            {e.patientName}
                          </div>

                          <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                            {e.eventType === 'surgery' ? e.surgery?.procedureName : e.appointmentTypeName}
                          </div>

                          <div className="text-[10px] text-slate-400 mt-1 flex items-center space-x-1 rtl:space-x-reverse truncate">
                            <MapPin className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{e.locationName}</span>
                          </div>

                          {e.eventType === 'surgery' && e.surgery && (
                            <div className="mt-1 pt-1 border-t border-purple-100 flex items-center justify-between text-[10px]">
                              <span className="text-purple-700 capitalize font-medium">
                                {getHospitalStatusText(e.surgery.hospitalConfirmationStatus)}
                              </span>
                              {e.surgery.hospitalReference && (
                                <span className="font-mono text-purple-600">
                                  #{e.surgery.hospitalReference}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === 'month' ? (
          /* MONTH VIEW - 7 Columns starting on Saturday (شنبه) */
          <div className="flex flex-col min-h-[600px]">
            {/* Header row with Saturday to Friday */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80 text-center py-2.5">
              {weekDayLabels.map((lbl, idx) => (
                <div
                  key={idx}
                  className={`text-xs font-bold uppercase ${
                    lbl.isWeekend ? 'text-rose-600' : 'text-slate-600'
                  }`}
                >
                  <span>{lbl.full}</span>
                </div>
              ))}
            </div>

            {/* 35 cells month grid */}
            <div className="grid grid-cols-7 grid-rows-5 divide-x rtl:divide-x-reverse divide-y divide-slate-100 flex-1">
              {getMonthCells().map((cell, idx) => {
                const isToday = isSameDay(cell.date, new Date());
                const dayEvents = events.filter((e) => isSameDay(cell.date, new Date(e.startTime)));
                const isFriday = cell.date.getDay() === 5;

                return (
                  <div
                    key={idx}
                    onClick={() => {
                      setCurrentDate(cell.date);
                      setViewMode('day');
                    }}
                    className={`p-2 transition cursor-pointer min-h-[100px] flex flex-col justify-between ${
                      cell.isCurrentMonth ? 'bg-white hover:bg-slate-50/80' : 'bg-slate-50/40 text-slate-300'
                    } ${isFriday ? 'bg-rose-50/20' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold w-6 h-6 rounded-full inline-flex items-center justify-center ${
                          isToday
                            ? 'bg-brand-600 text-white shadow-xs'
                            : cell.isCurrentMonth
                            ? 'text-slate-800'
                            : 'text-slate-400'
                        }`}
                      >
                        {formatDate(cell.date, { day: 'numeric' })}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600">
                          {dayEvents.length}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 mt-1 flex-1 overflow-hidden">
                      {dayEvents.slice(0, 3).map((e) => (
                        <div
                          key={e.id}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            onSelectEvent(e.id);
                          }}
                          className={`text-[10px] px-1.5 py-0.5 rounded truncate font-medium ${
                            e.eventType === 'surgery'
                              ? 'bg-purple-100 text-purple-900 border border-purple-200'
                              : 'bg-brand-50 text-brand-900 border border-brand-200'
                          }`}
                        >
                          {formatTime(e.startTime)} {e.patientName}
                        </div>
                      ))}
                      {dayEvents.length > 3 && (
                        <div className="text-[9px] text-slate-400 font-semibold px-1">
                          +{dayEvents.length - 3} {t('view_all')}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : viewMode === 'day' ? (
          /* DAY VIEW */
          <div className="p-6 max-w-3xl mx-auto space-y-3">
            <h3 className="font-bold text-base text-slate-900 mb-4 pb-2 border-b border-slate-100 flex items-center justify-between">
              <span>
                {formatDate(currentDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
              </span>
              <span className="text-xs text-slate-500 font-normal">
                {events.length} {t('cal_booked_slots')}
              </span>
            </h3>

            {events.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">{t('cal_no_events_day')}</div>
            ) : (
              events.map((e) => (
                <div
                  key={e.id}
                  onClick={() => onSelectEvent(e.id)}
                  className={`p-4 rounded-xl border cursor-pointer hover:shadow-md transition flex items-center justify-between ${
                    e.eventType === 'surgery' ? 'bg-purple-50/70 border-purple-200' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-start space-x-3 rtl:space-x-reverse">
                    <div
                      className={`p-2.5 rounded-xl ${
                        e.eventType === 'surgery' ? 'bg-purple-100 text-purple-700' : 'bg-brand-100 text-brand-700'
                      }`}
                    >
                      {e.eventType === 'surgery' ? <Activity className="w-5 h-5" /> : <CalendarIcon className="w-5 h-5" />}
                    </div>
                    <div>
                      <div className="flex items-center space-x-2 rtl:space-x-reverse">
                        <span className="font-bold text-sm text-slate-900">{e.patientName}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                          {e.eventType === 'surgery' ? t('event_surgery') : t('event_consultation')}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-800">
                          {getStatusText(e.status)}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        {e.eventType === 'surgery' ? e.surgery?.procedureName : e.appointmentTypeName}
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex items-center space-x-2 rtl:space-x-reverse">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{e.locationName}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right rtl:text-left">
                    <div className="font-bold text-sm text-slate-900 font-mono">
                      {formatTime(e.startTime)} - {formatTime(e.endTime)}
                    </div>
                    <div className="text-xs text-slate-400">
                      {Math.round((new Date(e.endTime).getTime() - new Date(e.startTime).getTime()) / 60000)}{' '}
                      {language === 'fa' ? 'دقیقه' : 'min'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          /* AGENDA VIEW */
          <div className="p-6 divide-y divide-slate-100">
            {events.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">{t('cal_no_events_range')}</div>
            ) : (
              events.map((e) => (
                <div
                  key={e.id}
                  onClick={() => onSelectEvent(e.id)}
                  className="py-3.5 flex items-center justify-between hover:bg-slate-50 px-3 rounded-xl cursor-pointer transition text-xs"
                >
                  <div className="flex items-center space-x-4 rtl:space-x-reverse">
                    <div className="w-32 text-slate-500 font-mono">
                      {formatDate(e.startTime, { month: 'short', day: 'numeric', weekday: 'short' })}
                    </div>
                    <div className="font-bold text-slate-900 w-32 font-mono">
                      {formatTime(e.startTime)}
                    </div>
                    <div>
                      <span className="font-bold text-slate-900">{e.patientName}</span>
                      <span className="text-slate-500 mx-2">
                        ({e.eventType === 'surgery' ? e.surgery?.procedureName : e.appointmentTypeName})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 rtl:space-x-reverse">
                    <span className="text-slate-500">{e.locationName}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 capitalize">
                      {getStatusText(e.status)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
