import React from 'react';
import { useT } from '@/i18n/useT';
import { formatDate } from '@/i18n/format';
import type { TodayCompletionReport } from '@/components/today-moments.helpers';

interface Props {
  isLoading: boolean;
  /** Tâches à terminer aujourd'hui, retards compris (perso et équipe). */
  left: number;
  late: number;
  habitsLeft: number;
  report: TodayCompletionReport;
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * Le bloc de tête de l'accueil : la date, puis LE chiffre du jour. Il porte le
 * `h1` de la page (l'en-tête mobile n'a pas de titre au repos).
 */
const HomeHero: React.FC<Props> = ({ isLoading, left, late, habitsLeft, report }) => {
  const { t, tp } = useT('dashboard');
  // Sans rien de fait dans la journée, « Tout est terminé » mentirait à un compte vide.
  const closed = left === 0 && report.total > 0;
  const lines: [string, string] = left > 0
    ? [tp('home.tasksLeft', left), t('home.toFinish')]
    : closed ? [t('home.allDone1'), t('home.allDone2')] : [t('home.nothing1'), t('home.nothing2')];

  const details = left > 0
    ? [late > 0 ? tp('home.late', late) : t('home.noneLate')]
    : closed ? [tp('dayClosed.tasks', report.tasksDone), tp('dayClosed.habits', report.habitsDone), tp('dayClosed.events', report.eventsToday)] : [];
  if (habitsLeft > 0) details.push(tp('summary.habitLeft', habitsLeft));

  return (
    <div className="mb-7 mt-10" data-testid="dashboard-hero">
      <p className="text-body font-medium text-[rgb(var(--color-text-primary))]">
        {capitalize(formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }))}
      </p>
      {isLoading ? (
        <>
          <h1 className="sr-only">{t('today.loading')}</h1>
          <div className="mb-2.5 mt-2 h-[5.6rem] w-56 animate-pulse rounded-row bg-[rgb(var(--color-chip-bg))]" aria-hidden="true" />
        </>
      ) : (
        <>
          <h1 className="mb-2.5 mt-2 text-hero font-bold text-[rgb(var(--color-text-primary))]">
            <span className="block">{lines[0]}</span>{' '}
            <span className="block">{lines[1]}</span>
          </h1>
          <p className="text-body font-medium text-[rgb(var(--color-text-primary))]">{details.join(' · ')}</p>
        </>
      )}
    </div>
  );
};

export default HomeHero;
