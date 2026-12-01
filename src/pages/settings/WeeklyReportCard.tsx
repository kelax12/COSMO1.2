import React from 'react';
import { Link } from 'react-router';
import { Share2, ChevronRight } from 'lucide-react';
import { useT } from '@/i18n/useT';

// Entrée vers le rapport de la semaine partageable (`/weekly-report`, mig. 268).
const WeeklyReportCard: React.FC = () => {
  const { t } = useT('settings');
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-[rgb(var(--color-accent-solid))] flex items-center justify-center shrink-0">
          <Share2 size={15} className="text-[rgb(var(--color-accent-solid-foreground))]" />
        </div>
        <div>
          <p className="text-sm font-bold text-[rgb(var(--color-text-primary))]">{t('help.weeklyReportTitle')}</p>
          <p className="text-xs text-[rgb(var(--color-text-secondary))]">{t('help.weeklyReportHint')}</p>
        </div>
      </div>
      <Link to="/weekly-report"
        className="inline-flex items-center justify-center gap-1.5 px-4 min-h-touch sm:min-h-[40px] rounded-xl text-xs font-semibold border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] shrink-0">
        {t('help.weeklyReportAction')} <ChevronRight size={12} />
      </Link>
    </div>
  );
};

export default WeeklyReportCard;
