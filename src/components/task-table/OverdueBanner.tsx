// Bandeau « N tâches en retard » de la page Tâches, sur ordinateur (#9).
import { AlertTriangle } from 'lucide-react';
import { useT } from '@/i18n/useT';
import RescheduleAllMenu from './RescheduleAllMenu';

interface OverdueBannerProps {
  count: number;
  onSnoozeAll: (deadline: string) => void;
}

const OverdueBanner = ({ count, onSnoozeAll }: OverdueBannerProps) => {
  const { tp } = useT('tasks');
  return (
    <div className="flex flex-wrap items-center gap-3 mb-4 px-4 py-3 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10">
      <AlertTriangle size={18} className="text-red-500 shrink-0" aria-hidden="true" />
      <span className="flex-1 text-label sm:text-sm font-medium text-red-700 dark:text-red-300">
        {tp('table.overdueCount', count)}
      </span>
      <RescheduleAllMenu
        onSnoozeAll={onSnoozeAll}
        className="px-3 min-h-touch sm:min-h-0 sm:py-1.5 rounded-lg text-label sm:text-sm font-semibold bg-red-600 hover:bg-red-700 text-white transition-colors"
      />
    </div>
  );
};

export default OverdueBanner;
