// Entrée vers le rapport hebdo partageable (`/weekly-report`), sous le titre
// sur mobile, à droite du titre sur ordinateur.
import React from 'react';
import { Link } from 'react-router';
import { useT } from '@/i18n/useT';

const WeeklyReportLink: React.FC = () => {
  const { t } = useT('statistics');
  return (
    <Link
      to="/weekly-report"
      title={t('page.weeklyReportHint')}
      className="block rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted md:inline-block"
    >
      {t('page.weeklyReport')}
    </Link>
  );
};

export default WeeklyReportLink;
