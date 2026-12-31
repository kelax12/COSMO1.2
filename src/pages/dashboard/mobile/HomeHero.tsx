import React from 'react';
import { Link } from 'react-router';
import { Calendar, CheckSquare, type LucideIcon } from 'lucide-react';
import { HabitIcon } from '@/components/icons/cosmo-icons';
import { useT } from '@/i18n/useT';
import { formatDate } from '@/i18n/format';
import type { TodayCompletionReport } from '@/components/today-moments.helpers';

interface Props {
  isLoading: boolean;
  /** Tâches à terminer aujourd'hui, retards compris (perso et équipe). */
  left: number;
  habitsLeft: number;
  /** Rendez-vous d'aujourd'hui qui ne sont pas encore finis. */
  eventsLeft: number;
  report: TodayCompletionReport;
}

interface Part {
  module: 'tasks' | 'habits' | 'agenda';
  to: string;
  icon: LucideIcon;
  label: string;
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * Le bloc de tête de l'accueil : la date, puis la journée dite en UNE phrase
 * (maquette 392). Chaque module nommé est une pastille à sa couleur, qui ouvre
 * son écran ; il disparaît de la phrase quand il ne reste rien. Porte le `h1`
 * de la page (l'en-tête mobile n'a pas de titre au repos).
 */
const HomeHero: React.FC<Props> = ({ isLoading, left, habitsLeft, eventsLeft, report }) => {
  const { t, tp } = useT('dashboard');
  const parts: Part[] = [];
  if (left > 0) parts.push({ module: 'tasks', to: '/tasks', icon: CheckSquare, label: tp('home.tasksLeft', left) });
  if (habitsLeft > 0) parts.push({ module: 'habits', to: '/habits', icon: HabitIcon, label: tp('home.habitsLeft', habitsLeft) });
  if (eventsLeft > 0) parts.push({ module: 'agenda', to: '/agenda', icon: Calendar, label: tp('home.eventsLeft', eventsLeft) });
  // Sans rien de fait dans la journée, « Tout est terminé » mentirait à un compte vide.
  const closed = parts.length === 0 && report.total > 0;

  return (
    <div className="m-on-tone pb-6 pt-3" data-testid="dashboard-hero">
      <p className="text-body font-medium">
        {capitalize(formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }))}
      </p>
      {isLoading ? (
        <>
          <h1 className="sr-only">{t('today.loading')}</h1>
          <div className="mt-2 h-[11rem] w-64 animate-pulse rounded-card bg-[rgb(var(--color-chip-bg))]" aria-hidden="true" />
        </>
      ) : parts.length > 0 ? (
        <h1 className="m-headline mt-2">
          <span className="block">{t('home.left')}</span>{' '}
          {parts.map(({ module, to, icon: Icon, label }, index) => (
            <span key={module} className="block">
              <Link to={to} data-module={module} className="m-pill">
                <Icon strokeWidth={2.4} aria-hidden="true" />
                {label}
              </Link>
              {index < parts.length - 2 && ', '}
              {index === parts.length - 2 && ` ${t('home.and')} `}
            </span>
          ))}
        </h1>
      ) : (
        <>
          <h1 className="m-headline mt-2">
            <span className="block">{t(closed ? 'home.allDone1' : 'home.nothing1')}</span>{' '}
            <span className="block">{t(closed ? 'home.allDone2' : 'home.nothing2')}</span>
          </h1>
          {closed && (
            <p className="mt-2.5 text-body font-medium">
              {[tp('dayClosed.tasks', report.tasksDone), tp('dayClosed.habits', report.habitsDone), tp('dayClosed.events', report.eventsToday)].join(' · ')}
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default HomeHero;
