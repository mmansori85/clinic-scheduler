import React from 'react';
import { WifiOff } from 'lucide-react';
import { useI18n } from '../i18n/context';

interface Props {
  isOffline: boolean;
}

export const OfflineBanner: React.FC<Props> = ({ isOffline }) => {
  const { t } = useI18n();

  if (!isOffline) return null;

  return (
    <div className="bg-red-600 text-white px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center space-x-2 rtl:space-x-reverse shadow-md sticky top-0 z-50">
      <WifiOff className="w-4 h-4 animate-pulse shrink-0" />
      <span>{t('offline_banner')}</span>
    </div>
  );
};
