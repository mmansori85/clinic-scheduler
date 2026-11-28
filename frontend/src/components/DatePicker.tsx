import React, { useState, useEffect, useRef } from 'react';
import { useI18n } from '../i18n/context';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface DatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
}

function parseLocalDate(yyyyMmDd: string): Date | null {
  if (!yyyyMmDd) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(yyyyMmDd);
  if (!match) return null;
  const y = parseInt(match[1], 10);
  const m = parseInt(match[2], 10) - 1;
  const d = parseInt(match[3], 10);
  const date = new Date(y, m, d, 12, 0, 0);
  return isNaN(date.getTime()) ? null : date;
}

function toLocalYyyyMmDd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export const DatePicker: React.FC<DatePickerProps> = ({
  value,
  onChange,
  placeholder,
  required,
  className = '',
}) => {
  const { t, formatDate, calendarType, getSolarHijriDateParts, language } = useI18n();
  const selectedDate = parseLocalDate(value);

  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState<Date>(() => selectedDate || new Date(new Date().setHours(12, 0, 0, 0)));
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedDate) {
      setViewDate(selectedDate);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const getFirstOfCurrentMonth = (base: Date): Date => {
    if (calendarType === 'persian') {
      const parts = getSolarHijriDateParts(base);
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12, 0, 0);
      d.setDate(d.getDate() - (parts.day - 1));
      return d;
    }
    return new Date(base.getFullYear(), base.getMonth(), 1, 12, 0, 0);
  };

  const navigateMonth = (delta: number) => {
    const first = getFirstOfCurrentMonth(viewDate);
    if (calendarType === 'persian') {
      if (delta > 0) {
        first.setDate(first.getDate() + 32);
      } else {
        first.setDate(first.getDate() - 1);
      }
      const p = getSolarHijriDateParts(first);
      first.setDate(first.getDate() - (p.day - 1));
      setViewDate(first);
    } else {
      setViewDate(new Date(first.getFullYear(), first.getMonth() + delta, 1, 12, 0, 0));
    }
  };

  const handleYearChange = (targetYear: number) => {
    const first = getFirstOfCurrentMonth(viewDate);
    if (calendarType === 'persian') {
      const currentParts = getSolarHijriDateParts(first);
      const diffYears = targetYear - currentParts.year;
      const approx = new Date(first.getTime());
      approx.setDate(approx.getDate() + Math.round(diffYears * 365.2422));
      // Fine-tune to exact targetYear and currentParts.month
      let guard = 0;
      while (guard < 40) {
        const p = getSolarHijriDateParts(approx);
        if (p.year === targetYear && p.month === currentParts.month) {
          approx.setDate(approx.getDate() - (p.day - 1));
          break;
        }
        const deltaDays = (targetYear - p.year) * 365 + (currentParts.month - p.month) * 30;
        approx.setDate(approx.getDate() + (deltaDays === 0 ? 1 : Math.sign(deltaDays) * Math.min(Math.abs(deltaDays), 15)));
        guard++;
      }
      setViewDate(approx);
    } else {
      setViewDate(new Date(targetYear, first.getMonth(), 1, 12, 0, 0));
    }
  };

  // Build Saturday-first month grid cells
  const buildCells = () => {
    const first = getFirstOfCurrentMonth(viewDate);
    const currentMonthVal =
      calendarType === 'persian' ? getSolarHijriDateParts(first).month : first.getMonth();

    const dow = first.getDay(); // 0=Sun ... 6=Sat
    const diffToSat = dow === 6 ? 0 : -(dow + 1);
    const gridStart = new Date(first.getTime());
    gridStart.setDate(first.getDate() + diffToSat);

    const cells: { date: Date; isCurrentMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getTime());
      d.setDate(gridStart.getDate() + i);
      const isCurrentMonth =
        calendarType === 'persian'
          ? getSolarHijriDateParts(d).month === currentMonthVal
          : d.getMonth() === currentMonthVal;
      cells.push({ date: d, isCurrentMonth });
    }

    // Trim trailing 6th week if all 7 days belong to next month
    if (cells.slice(35).every((c) => !c.isCurrentMonth)) {
      return cells.slice(0, 35);
    }
    return cells;
  };

  const today = new Date();
  const todayNoon = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0);

  const currentYear =
    calendarType === 'persian' ? getSolarHijriDateParts(viewDate).year : viewDate.getFullYear();
  const thisYear =
    calendarType === 'persian' ? getSolarHijriDateParts(todayNoon).year : todayNoon.getFullYear();

  const yearOptions: number[] = [];
  for (let y = thisYear + 5; y >= thisYear - 105; y--) {
    yearOptions.push(y);
  }

  const weekHeaders = [
    { label: t('weekday_sat'), isWeekend: false },
    { label: t('weekday_sun'), isWeekend: false },
    { label: t('weekday_mon'), isWeekend: false },
    { label: t('weekday_tue'), isWeekend: false },
    { label: t('weekday_wed'), isWeekend: false },
    { label: t('weekday_thu'), isWeekend: false },
    { label: t('weekday_fri'), isWeekend: true },
  ];

  const handleSelect = (d: Date) => {
    onChange(toLocalYyyyMmDd(d));
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Hidden native input for HTML form required validation */}
      {required && (
        <input
          type="text"
          value={value}
          onChange={() => {}}
          required
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        />
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white hover:border-brand-400 focus:ring-2 focus:ring-brand-500 outline-none flex items-center justify-between text-left rtl:text-right transition ${className}`}
      >
        <span className={`truncate ${selectedDate ? 'text-slate-900 font-medium' : 'text-slate-400'}`}>
          {selectedDate
            ? formatDate(selectedDate, { year: 'numeric', month: 'short', day: 'numeric' })
            : placeholder || (language === 'fa' ? 'انتخاب تاریخ...' : 'Select date...')}
        </span>
        <span className="flex items-center space-x-1 rtl:space-x-reverse shrink-0 ml-1 rtl:ml-0 rtl:mr-1">
          {!required && selectedDate && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
              title={language === 'fa' ? 'پاک کردن' : 'Clear'}
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
        </span>
      </button>

      {open && (
        <div className="absolute z-50 mt-1.5 w-64 bg-white rounded-xl shadow-2xl border border-slate-200 p-3 left-0 rtl:left-auto rtl:right-0">
          {/* Header: Month navigation & Year selector */}
          <div className="flex items-center justify-between mb-2 gap-1">
            <button
              type="button"
              onClick={() => navigateMonth(-1)}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 transition"
              title={language === 'fa' ? 'ماه قبل' : 'Previous month'}
            >
              <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
            </button>

            <div className="flex items-center space-x-1 rtl:space-x-reverse">
              <span className="text-xs font-bold text-slate-800">
                {formatDate(viewDate, { month: 'long' })}
              </span>
              <select
                value={currentYear}
                onChange={(e) => handleYearChange(parseInt(e.target.value, 10))}
                className="text-xs font-bold text-brand-700 bg-slate-50 border border-slate-200 rounded-md px-1 py-0.5 outline-none cursor-pointer"
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {language === 'fa'
                      ? yr.toLocaleString('fa-IR', { useGrouping: false })
                      : yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => navigateMonth(1)}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 transition"
              title={language === 'fa' ? 'ماه بعد' : 'Next month'}
            >
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>

          {/* Weekday Headers (Saturday -> Friday) */}
          <div className="grid grid-cols-7 text-center mb-1">
            {weekHeaders.map((w, idx) => (
              <div
                key={idx}
                className={`text-[10px] font-bold py-1 ${
                  w.isWeekend ? 'text-rose-500' : 'text-slate-400'
                }`}
              >
                {w.label}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {buildCells().map((cell, idx) => {
              const isSelected = selectedDate ? isSameDay(cell.date, selectedDate) : false;
              const isToday = isSameDay(cell.date, todayNoon);
              const isFriday = cell.date.getDay() === 5;

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelect(cell.date)}
                  className={`h-7 w-full rounded-lg text-xs transition flex items-center justify-center ${
                    isSelected
                      ? 'bg-brand-600 text-white font-bold shadow-xs'
                      : isToday
                      ? 'bg-brand-50 text-brand-700 font-bold border border-brand-200'
                      : cell.isCurrentMonth
                      ? isFriday
                        ? 'text-rose-600 hover:bg-rose-50 font-medium'
                        : 'text-slate-800 hover:bg-slate-100 font-medium'
                      : 'text-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {formatDate(cell.date, { day: 'numeric' })}
                </button>
              );
            })}
          </div>

          {/* Footer: Today shortcut & calendar badge */}
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => handleSelect(todayNoon)}
              className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 px-2 py-0.5 rounded hover:bg-brand-50 transition"
            >
              {t('today')}
            </button>
            <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full font-medium">
              {calendarType === 'persian'
                ? language === 'fa'
                  ? 'هجری خورشیدی'
                  : 'Solar Hijri'
                : language === 'fa'
                ? 'میلادی'
                : 'Gregorian'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
