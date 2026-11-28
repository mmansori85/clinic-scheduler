import React, { useState, useEffect } from 'react';
import { Location, AppointmentType, User } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import { MapPin, Tag, Plus, Clock } from 'lucide-react';

interface Props {
  currentUser: User;
}

export const LocationsPage: React.FC<Props> = ({ currentUser }) => {
  const { t, language } = useI18n();
  const [locations, setLocations] = useState<Location[]>([]);
  const [appointmentTypes, setAppointmentTypes] = useState<AppointmentType[]>([]);
  const [loading, setLoading] = useState(false);

  // Modals
  const [isLocModalOpen, setIsLocModalOpen] = useState(false);
  const [locName, setLocName] = useState('');
  const [locType, setLocType] = useState<'hospital' | 'private_office' | 'other'>('hospital');
  const [locAddress, setLocAddress] = useState('');

  const [isTypeModalOpen, setIsTypeModalOpen] = useState(false);
  const [typeName, setTypeName] = useState('');
  const [typeDuration, setTypeDuration] = useState(30);
  const [typeColor, setTypeColor] = useState('#0284c7');

  const canManageLocations = currentUser.permissions.includes('locations:manage');
  const canManageTypes = currentUser.permissions.includes('appointment_types:manage');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [lRes, tRes] = await Promise.all([
        api.getLocations(),
        api.getAppointmentTypes(),
      ]);
      setLocations(lRes.locations);
      setAppointmentTypes(tRes.appointmentTypes);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createLocation({
        name: locName,
        type: locType,
        address: locAddress,
      });
      setIsLocModalOpen(false);
      setLocName('');
      setLocAddress('');
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCreateType = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAppointmentType({
        name: typeName,
        defaultDurationMinutes: typeDuration,
        colorCode: typeColor,
      });
      setIsTypeModalOpen(false);
      setTypeName('');
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
        <h2 className="font-bold text-base text-slate-900">{t('locations_title')}</h2>
        <p className="text-xs text-slate-500 mt-1">
          {t('locations_subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Locations List */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2 rtl:space-x-reverse">
              <MapPin className="w-4 h-4 text-brand-600" />
              <h3 className="font-bold text-sm text-slate-900">{t('operational_locations')}</h3>
            </div>
            {canManageLocations && (
              <button
                onClick={() => setIsLocModalOpen(true)}
                className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-lg shadow-2xs flex items-center space-x-1 rtl:space-x-reverse"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('btn_add_location')}</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {locations.map((loc) => (
              <div key={loc.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-start justify-between text-xs">
                <div>
                  <div className="font-bold text-slate-900">{loc.name}</div>
                  <div className="text-slate-500 mt-0.5">{loc.address || '—'}</div>
                  <div className="flex items-center space-x-2 rtl:space-x-reverse mt-1">
                    <span className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-semibold uppercase">
                      {loc.type.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">TZ: {loc.iana_timezone}</span>
                  </div>
                </div>

                <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                  loc.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                }`}>
                  {loc.is_active ? (language === 'fa' ? 'فعال' : 'Active') : (language === 'fa' ? 'غیرفعال' : 'Inactive')}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Appointment Types List */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2 rtl:space-x-reverse">
              <Tag className="w-4 h-4 text-brand-600" />
              <h3 className="font-bold text-sm text-slate-900">{t('consultation_types')}</h3>
            </div>
            {canManageTypes && (
              <button
                onClick={() => setIsTypeModalOpen(true)}
                className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-lg shadow-2xs flex items-center space-x-1 rtl:space-x-reverse"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('btn_add_type')}</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {appointmentTypes.map((tItem) => (
              <div key={tItem.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2.5 rtl:space-x-reverse">
                  <div className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: tItem.color_code || '#0284c7' }} />
                  <div>
                    <div className="font-bold text-slate-900">{tItem.name}</div>
                    <div className="text-[11px] text-slate-500 flex items-center space-x-1 rtl:space-x-reverse mt-0.5">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{t('default_duration')}: <strong>{tItem.default_duration_minutes} {language === 'fa' ? 'دقیقه' : 'minutes'}</strong></span>
                    </div>
                  </div>
                </div>

                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800">
                  {language === 'fa' ? 'فعال' : 'Active'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add Location Modal */}
      {isLocModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900">{t('btn_add_location')}</h3>
            <form onSubmit={handleCreateLocation} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">{language === 'fa' ? 'نام مرکز / بیمارستان *' : 'Location Name *'}</label>
                <input
                  type="text"
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  placeholder={language === 'fa' ? 'مثال: بیمارستان تخصصی، مطب مرکزی' : 'e.g. Westside Surgical Pavilion'}
                  className="w-full px-3 py-1.5 border rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">{language === 'fa' ? 'نوع مرکز' : 'Facility Type'}</label>
                <select
                  value={locType}
                  onChange={(e) => setLocType(e.target.value as any)}
                  className="w-full px-3 py-1.5 border rounded-lg"
                >
                  <option value="hospital">{language === 'fa' ? 'بیمارستان / مرکز جراحی' : 'Hospital / Surgical Center'}</option>
                  <option value="private_office">{language === 'fa' ? 'مطب خصوصی' : 'Private Practice Office'}</option>
                  <option value="other">{language === 'fa' ? 'سایر مراکز بالینی' : 'Other Clinical Facility'}</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">{language === 'fa' ? 'آدرس' : 'Street Address'}</label>
                <input
                  type="text"
                  value={locAddress}
                  onChange={(e) => setLocAddress(e.target.value)}
                  className="w-full px-3 py-1.5 border rounded-lg"
                />
              </div>

              <div className="flex justify-end space-x-2 rtl:space-x-reverse pt-3 border-t">
                <button type="button" onClick={() => setIsLocModalOpen(false)} className="px-3 py-1.5 text-slate-600">{t('cancel')}</button>
                <button type="submit" className="px-4 py-1.5 bg-brand-600 text-white font-semibold rounded-lg">{t('done')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Appointment Type Modal */}
      {isTypeModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900">{t('btn_add_type')}</h3>
            <form onSubmit={handleCreateType} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">{language === 'fa' ? 'عنوان نوبت *' : 'Type Name *'}</label>
                <input
                  type="text"
                  value={typeName}
                  onChange={(e) => setTypeName(e.target.value)}
                  placeholder={language === 'fa' ? 'مثال: ویزیت اولیه، تزریق مفصلی' : 'e.g. Cortisone Injection Procedure'}
                  className="w-full px-3 py-1.5 border rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">{t('default_duration')} ({language === 'fa' ? 'دقیقه' : 'Minutes'}) *</label>
                <input
                  type="number"
                  min="5"
                  step="5"
                  value={typeDuration}
                  onChange={(e) => setTypeDuration(parseInt(e.target.value, 10) || 15)}
                  className="w-full px-3 py-1.5 border rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">{language === 'fa' ? 'رنگ نشانگر' : 'Color Code'}</label>
                <input
                  type="color"
                  value={typeColor}
                  onChange={(e) => setTypeColor(e.target.value)}
                  className="w-full h-8 px-1 py-1 border rounded-lg cursor-pointer"
                />
              </div>

              <div className="flex justify-end space-x-2 rtl:space-x-reverse pt-3 border-t">
                <button type="button" onClick={() => setIsTypeModalOpen(false)} className="px-3 py-1.5 text-slate-600">{t('cancel')}</button>
                <button type="submit" className="px-4 py-1.5 bg-brand-600 text-white font-semibold rounded-lg">{t('done')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
