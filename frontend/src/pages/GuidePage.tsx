import React, { useState } from 'react';
import { User } from '../types';
import { useI18n } from '../i18n/context';
import { useBranding } from '../branding/context';
import {
  BookOpen,
  Calendar,
  Activity,
  Users,
  Clock,
  ShieldCheck,
  Palette,
  ArrowRight,
  ChevronDown,
  HelpCircle,
  CheckCircle2,
  Stethoscope,
  ClipboardList,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onNavigateTab: (tab: string) => void;
}

type RoleFilter = 'all' | 'doctor' | 'secretary';

interface GuideSection {
  id: string;
  roles: ('doctor' | 'secretary')[];
  targetTab: string;
  icon: React.ReactNode;
  accentClass: string;
  titleEn: string;
  titleFa: string;
  summaryEn: string;
  summaryFa: string;
  stepsEn: string[];
  stepsFa: string[];
  tipEn: string;
  tipFa: string;
}

interface FaqItem {
  qEn: string;
  qFa: string;
  aEn: string;
  aFa: string;
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'solar-hijri',
    roles: ['doctor', 'secretary'],
    targetTab: 'calendar',
    icon: <Calendar className="w-5 h-5" />,
    accentClass: 'bg-brand-50 text-brand-700 border-brand-200',
    titleEn: '1. Solar Hijri Calendar & Language Switching',
    titleFa: '۱. تقویم هجری خورشیدی و تغییر زبان',
    summaryEn:
      'The platform uses the Iranian Solar Hijri (Shamsi) calendar by default with weeks starting on Saturday.',
    summaryFa:
      'این سامانه به‌صورت پیش‌فرض بر اساس تقویم هجری خورشیدی تنظیم شده و روزهای هفته از شنبه تا جمعه نمایش داده می‌شوند.',
    stepsEn: [
      'Use the Calendar button in the top bar anytime to switch between Solar Hijri and Gregorian dates.',
      'Use the Language button (English / فارسی) to flip between English (LTR) and Farsi (RTL) layouts.',
      'All booking and patient date pickers open directly in Solar Hijri with Saturday as the first day.',
    ],
    stepsFa: [
      'از دکمه بالای صفحه می‌توانید هر زمان بین گاه‌شماری «هجری خورشیدی» و «میلادی» جابجا شوید.',
      'دکمه تغییر زبان (فارسی / English) کل محیط نرم‌افزار و جهت چیدمان (راست‌به‌چپ / چپ‌به‌راست) را تغییر می‌دهد.',
      'تمام فرم‌های ثبت نوبت، جراحی و تاریخ تولد دارای تقویم شمسی با شروع هفته از روز شنبه هستند.',
    ],
    tipEn: 'Friday is automatically highlighted as the weekend across week and month grids.',
    tipFa: 'روز جمعه به‌عنوان تعطیلات آخر هفته در نمای هفتگی و ماهانه با رنگ متمایز مشخص شده است.',
  },
  {
    id: 'unified-calendar',
    roles: ['doctor', 'secretary'],
    targetTab: 'calendar',
    icon: <CheckCircle2 className="w-5 h-5" />,
    accentClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    titleEn: '2. Unified Calendar & Zero Double-Booking',
    titleFa: '۲. تقویم یکپارچه و جلوگیری قطعی از تداخل نوبت',
    summaryEn:
      'Private clinic consultations and hospital surgeries live on one timeline so two bookings can never overlap.',
    summaryFa:
      'تمامی ویزیت‌های مطب و اعمال جراحی بیمارستان‌ها در یک تقویم یکپارچه نمایش داده می‌شوند تا هیچ تداخلی رخ ندهد.',
    stepsEn: [
      'Switch between Day, Week (Sat–Fri), Month, and Agenda views using the calendar toolbar.',
      'Filter events by clinic/hospital location or by Consultation vs. Surgery.',
      'If two secretaries try to book the same time slot across different facilities, the database automatically rejects the conflict.',
    ],
    stepsFa: [
      'در نوار بالای تقویم می‌توانید بین نمای روزانه، هفتگی (شنبه تا جمعه)، ماهانه و فهرست جابجا شوید.',
      'امکان فیلتر بر اساس مرکز درمانی یا نوع برنامه (فقط ویزیت‌ها یا فقط جراحی‌ها) وجود دارد.',
      'حتی در صورت ثبت همزمان توسط دو منشی در مراکز مختلف، سیستم به‌صورت خودکار از تداخل زمانی جلوگیری می‌کند.',
    ],
    tipEn: 'Cancelling an appointment immediately frees that time window for another patient.',
    tipFa: 'بلافاصله پس از لغو یک نوبت، آن بازه زمانی برای پذیرش بیمار جدید یا افراد لیست انتظار آزاد می‌شود.',
  },
  {
    id: 'bookings-surgeries',
    roles: ['doctor', 'secretary'],
    targetTab: 'surgeries',
    icon: <Activity className="w-5 h-5" />,
    accentClass: 'bg-purple-50 text-purple-700 border-purple-200',
    titleEn: '3. Booking Consultations & Hospital Surgeries',
    titleFa: '۳. ثبت نوبت ویزیت و رزرو اتاق عمل بیمارستان',
    summaryEn:
      'Track both office visits and multi-hour surgical procedures along with hospital confirmation statuses.',
    summaryFa:
      'نوبت‌های ویزیت مطب و پرونده‌های جراحی بیمارستانی را همراه با وضعیت تأیید اتاق عمل مدیریت کنید.',
    stepsEn: [
      'Click "Book Consultation" or "Reserve Surgery" from the Dashboard or Calendar toolbar.',
      'Use "Check Slot" inside the modal to verify availability and working hours before saving.',
      'For surgeries, record the Hospital Case Reference and update confirmation status (Pending -> Confirmed / Rejected).',
    ],
    stepsFa: [
      'از پیشخوان یا صفحه تقویم دکمه «ثبت نوبت ویزیت» یا «رزرو نوبت جراحی» را بزنید.',
      'قبل از ثبت نهایی می‌توانید با دکمه بررسی زمان، آزاد بودن ساعت و تطابق با برنامه حضور پزشک را چک کنید.',
      'برای اعمال جراحی، کد پیگیری بیمارستان و وضعیت تأیید (در انتظار / تأییدشده / ردشده) را به‌روزرسانی کنید.',
    ],
    tipEn: 'Consultations appear in your theme color while surgeries appear in purple for instant visual clarity.',
    tipFa: 'نوبت‌های ویزیت با رنگ سازمانی مطب و عمل‌های جراحی با رنگ بنفش نمایش داده می‌شوند.',
  },
  {
    id: 'patients-privacy',
    roles: ['doctor', 'secretary'],
    targetTab: 'patients',
    icon: <Users className="w-5 h-5" />,
    accentClass: 'bg-sky-50 text-sky-700 border-sky-200',
    titleEn: '4. Patient Records & National ID Encryption',
    titleFa: '۴. پرونده بیماران و امنیت کد ملی',
    summaryEn:
      'Patient National IDs are encrypted at rest with AES-256-GCM and masked by default for privacy.',
    summaryFa:
      'کد ملی بیماران به‌صورت رمزنگاری‌شده ذخیره می‌شود و به‌طور پیش‌فرض برای حفظ محرمانگی به‌شکل ماسک‌شده نمایش داده می‌شود.',
    stepsEn: [
      'Register new patients with National ID (default issuing country: Iran), DOB, and phone number.',
      'Duplicate National IDs are automatically detected and blocked without exposing raw stored numbers.',
      'Doctors (with permission) can click "Decrypt" on a patient file to reveal the National ID — every reveal is audit-logged.',
    ],
    stepsFa: [
      'هنگام ثبت بیمار جدید، کد ملی (با پیش‌فرض کشور ایران)، تاریخ تولد شمسی و شماره تماس را وارد کنید.',
      'در صورت ثبت کد ملی تکراری، سامانه از ایجاد پرونده تکراری جلوگیری کرده و پرونده قبلی را نمایش می‌دهد.',
      'پزشک (با دسترسی مجاز) می‌تواند در پرونده بیمار دکمه رمزگشایی کد ملی را بزند؛ هر مشاهده در لاگ امنیتی ثبت می‌شود.',
    ],
    tipEn: 'You can search patients quickly by typing either their name, phone number, or full National ID.',
    tipFa: 'در کادر جستجوی بیماران می‌توانید بر اساس نام، شماره تماس یا کد ملی کامل جستجو کنید.',
  },
  {
    id: 'availability-waitlist',
    roles: ['doctor', 'secretary'],
    targetTab: 'availability',
    icon: <Clock className="w-5 h-5" />,
    accentClass: 'bg-amber-50 text-amber-700 border-amber-200',
    titleEn: '5. Working Hours, Exceptions & Waiting List',
    titleFa: '۵. ساعات حضور، مرخصی‌ها و لیست انتظار',
    summaryEn:
      'Define weekly clinic/hospital operating hours, block holidays or conferences, and fill cancelled slots fast.',
    summaryFa:
      'برنامه هفتگی حضور در مطب و بیمارستان‌ها، روزهای تعطیل/مرخصی و صف بیماران در انتظار نوبت را مدیریت کنید.',
    stepsEn: [
      'Set recurring weekly hours per location under the Availability tab.',
      'Add Date Exceptions for conferences, vacations, or extra clinic days.',
      'Add urgent patients to the Waiting List so secretaries can immediately assign them when a slot opens.',
    ],
    stepsFa: [
      'در بخش «برنامه کاری و حضور»، ساعات حضور هفتگی پزشک در هر مطب یا بیمارستان را تعریف کنید.',
      'برای روزهای تعطیل، کنفرانس‌ها یا مرخصی‌ها، از بخش ثبت استثنا تاریخ مورد نظر را مسدود کنید.',
      'بیماران اورژانسی را در «لیست انتظار» ثبت کنید تا در صورت لغو یک نوبت، سریعاً جایگزین شوند.',
    ],
    tipEn: 'Add all clinic offices and hospital surgical suites in the Locations tab first.',
    tipFa: 'ابتدا مطب و بیمارستان‌های طرف قرارداد را در بخش «مراکز و مطب‌ها» ثبت و مدیریت کنید.',
  },
  {
    id: 'admin-security',
    roles: ['doctor'],
    targetTab: 'users',
    icon: <ShieldCheck className="w-5 h-5" />,
    accentClass: 'bg-rose-50 text-rose-700 border-rose-200',
    titleEn: '6. Branding, Staff Permissions & Audit Security',
    titleFa: '۶. برندینگ مطب، دسترسی پرسنل و امنیت حساب',
    summaryEn:
      'Doctors control clinic branding, secretary accounts, granular permissions, and immutable security logs.',
    summaryFa:
      'پزشک مدیریت کامل برندینگ کلینیک، حساب کاربری منشی‌ها، دسترسی‌های تفکیک‌شده و گزارش‌های بازرسی امنیتی را بر عهده دارد.',
    stepsEn: [
      'Click the Palette icon in the top bar anytime to change Clinic Name, Doctor Name, Specialty, Logo, or Theme Color.',
      'Under Staff & Roles, create secretary accounts and toggle individual permission overrides.',
      'Review the Audit Trail for every login, logout, password change, booking, and National ID reveal. Use the Key icon to update your password.',
    ],
    stepsFa: [
      'با کلیک روی آیکون پالت رنگ در نوار بالا، نام پزشک، نام مطب، تخصص، لوگو و رنگ سامانه را در هر زمان تغییر دهید.',
      'در تب «پرسنل و دسترسی‌ها» حساب منشی جدید بسازید و دسترسی‌های اختصاصی هر فرد را تنظیم کنید.',
      'تمامی ورودها، خروج‌ها، تغییرات رمز عبور و مشاهدات کد ملی در «گزارش بازرسی و امنیت» ثبت تغییرناپذیر دارند.',
    ],
    tipEn: 'Always click Sign Out in the top bar when leaving a shared clinic reception computer.',
    tipFa: 'هنگام ترک سیستم پذیرش مطب، حتماً از طریق دکمه خروج در نوار بالا از حساب کاربری خارج شوید.',
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    qEn: 'Why did the system block my appointment with a conflict error?',
    qFa: 'چرا سامانه هنگام ثبت نوبت پیغام تداخل زمانی می‌دهد؟',
    aEn: 'A surgeon can only be in one location at a time. Check the Unified Calendar for another consultation or surgery at the same hour — even at a different hospital or clinic.',
    aFa: 'پزشک همزمان نمی‌تواند در دو مکان حضور داشته باشد. تقویم یکپارچه را بررسی کنید؛ احتمالاً در همان ساعت نوبت ویزیت یا عمل جراحی دیگری در مطب یا بیمارستان دیگر ثبت شده است.',
  },
  {
    qEn: 'How can secretaries view a patient National ID?',
    qFa: 'آیا منشی‌ها می‌توانند کد ملی بیماران را به‌صورت کامل ببینند؟',
    aEn: 'By default, National IDs are masked (••••••) for secretaries to protect patient privacy. Only the doctor—or a staff member explicitly granted "patients:decrypt_national_id" in Staff & Roles—can reveal it.',
    aFa: 'به‌صورت پیش‌فرض کد ملی برای منشی‌ها ماسک‌شده است. فقط پزشک یا پرسنلی که در بخش «پرسنل و دسترسی‌ها» مجوز رمزگشایی کد ملی برایشان فعال شده باشد امکان مشاهده آن را دارند.',
  },
  {
    qEn: 'Can I switch between Solar Hijri (Shamsi) and Gregorian calendars?',
    qFa: 'آیا می‌توانم تاریخ‌های سامانه را موقتاً به میلادی تغییر دهم؟',
    aEn: 'Yes. Solar Hijri starting on Saturday is the default, and clicking the Calendar pill in the top navigation bar toggles all views and date pickers between Solar Hijri and Gregorian.',
    aFa: 'بله. پیش‌فرض سامانه تقویم هجری خورشیدی با شروع هفته از شنبه است، اما با کلیک بر روی دکمه گاه‌شماری در نوار بالا، تمام نماها و فرم‌ها به میلادی و برعکس تغییر می‌کنند.',
  },
  {
    qEn: 'How do I change the clinic name, logo, or accent color after setup?',
    qFa: 'چگونه نام مطب، تخصص یا رنگ قالب را بعد از راه‌اندازی اولیه تغییر دهم؟',
    aEn: 'Sign in with the Doctor account and click the Palette icon in the top header to open Practice Branding & Theme settings.',
    aFa: 'با حساب پزشک وارد شوید و روی آیکون پالت رنگ در نوار بالای صفحه کلیک کنید تا پنجره تنظیمات هویت بصری و برندینگ مطب باز شود.',
  },
];

export const GuidePage: React.FC<Props> = ({ currentUser, onNavigateTab }) => {
  const { language } = useI18n();
  const { displayClinicName, displayDoctorName } = useBranding();
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const isFa = language === 'fa';

  const visibleSections = GUIDE_SECTIONS.filter(
    (s) => roleFilter === 'all' || s.roles.includes(roleFilter)
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start space-x-3.5 rtl:space-x-reverse">
          <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 border border-brand-200 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {isFa ? 'راهنمای جامع استفاده از سامانه' : 'Interactive Platform User Guide'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {isFa
                ? `آموزش گام‌به‌گام کار با ${displayClinicName}${displayDoctorName ? ` (${displayDoctorName})` : ''} برای پزشک و منشی‌ها`
                : `Step-by-step instructions for ${displayClinicName}${displayDoctorName ? ` (${displayDoctorName})` : ''} workflows`}
            </p>
          </div>
        </div>

        {/* Role Filter Pills */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`px-3 py-1.5 rounded-lg transition ${
              roleFilter === 'all' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'hover:text-slate-900'
            }`}
          >
            {isFa ? 'همه آموزش‌ها' : 'All Guides'}
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('doctor')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center space-x-1 rtl:space-x-reverse ${
              roleFilter === 'doctor' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'hover:text-slate-900'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5 text-brand-600" />
            <span>{isFa ? 'راهنمای پزشک' : 'Doctor'}</span>
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('secretary')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center space-x-1 rtl:space-x-reverse ${
              roleFilter === 'secretary' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5 text-brand-600" />
            <span>{isFa ? 'راهنمای منشی' : 'Secretary'}</span>
          </button>
        </div>
      </div>

      {/* Tutorial Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {visibleSections.map((sec) => {
          const canOpenTarget =
            sec.targetTab !== 'users' || currentUser.permissions.includes('users:manage');

          return (
            <div
              key={sec.id}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 flex flex-col justify-between hover:border-brand-300 transition"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center space-x-2.5 rtl:space-x-reverse">
                    <div className={`p-2 rounded-xl border shrink-0 ${sec.accentClass}`}>
                      {sec.icon}
                    </div>
                    <h2 className="font-bold text-sm text-slate-900 leading-snug">
                      {isFa ? sec.titleFa : sec.titleEn}
                    </h2>
                  </div>
                </div>

                <p className="text-xs text-slate-600 mb-3 leading-relaxed">
                  {isFa ? sec.summaryFa : sec.summaryEn}
                </p>

                <ul className="space-y-2 mb-4">
                  {(isFa ? sec.stepsFa : sec.stepsEn).map((step, i) => (
                    <li
                      key={i}
                      className="flex items-start space-x-2 rtl:space-x-reverse text-xs text-slate-700"
                    >
                      <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        {isFa ? (i + 1).toLocaleString('fa-IR') : i + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="text-[11px] text-slate-500 flex items-center space-x-1.5 rtl:space-x-reverse">
                  <Palette className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                  <span>{isFa ? sec.tipFa : sec.tipEn}</span>
                </div>

                {canOpenTarget && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab(sec.targetTab)}
                    className="px-3 py-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-semibold shrink-0 flex items-center space-x-1 rtl:space-x-reverse transition"
                  >
                    <span>{isFa ? 'مشاهده بخش' : 'Open Section'}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Collapsible FAQ Section */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-6 py-4 bg-slate-50/70 border-b border-slate-100 flex items-center space-x-2 rtl:space-x-reverse">
          <HelpCircle className="w-4 h-4 text-brand-600" />
          <h3 className="font-bold text-sm text-slate-900">
            {isFa ? 'پرسش‌های متداول و عیب‌یابی سریع' : 'Frequently Asked Questions & Quick Tips'}
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div key={idx} className="px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between text-left rtl:text-right text-xs font-semibold text-slate-800 hover:text-brand-700 transition"
                >
                  <span>{isFa ? item.qFa : item.qEn}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180 text-brand-600' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                    {isFa ? item.aFa : item.aEn}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* About & Credits */}
      <div className="bg-slate-50 rounded-2xl border border-slate-200/80 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <div>
          {isFa ? (
            <>
              طراحی و توسعه توسط <span className="font-semibold text-slate-700">aminestman</span> با همکاری{' '}
              <span className="font-semibold text-slate-700">Antigravity</span>
            </>
          ) : (
            <>
              Crafted by <span className="font-semibold text-slate-700">aminestman</span> in collaboration with{' '}
              <span className="font-semibold text-slate-700">Antigravity</span>
            </>
          )}
        </div>
        <a
          href="https://github.com/mmansori85"
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-600 hover:text-brand-700 font-mono text-[11px] hover:underline"
        >
          github.com/mmansori85
        </a>
      </div>
    </div>
  );
};
