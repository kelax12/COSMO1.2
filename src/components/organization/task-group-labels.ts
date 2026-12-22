import { format } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import { translator } from '@/i18n/useT';
import { addDaysToKey, todayKeyInTz } from '@/lib/timezone';
import { priorityLabelOf, PRIORITY_META } from './team-projects.helpers';

/** Titre d'un groupe de tâches : le critère de tri, en gros dans la marge. */
export interface TaskGroupLabel {
  label: string;
  /** Sous-titre ; à défaut, le nombre de tâches. */
  sub?: string;
  /** Aujourd'hui : le sous-titre prend la couleur d'accent. */
  current?: boolean;
  dot?: string;
  danger?: boolean;
}

/** « Jeu. 24 », ou « Mar. 5 janv. » hors du mois en cours. */
export const dayGroupLabel = (day: string, today: string = todayKeyInTz()): TaskGroupLabel => {
  const text = format(new Date(`${day}T12:00:00`), day.slice(0, 7) === today.slice(0, 7) ? 'EEE d' : 'EEE d MMM', { locale: getDateLocale() });
  const { t } = translator('common');
  return {
    label: text.charAt(0).toLocaleUpperCase() + text.slice(1),
    ...(day === today ? { sub: t('relativeDay.today'), current: true } : {}),
    ...(day === addDaysToKey(today, 1) ? { sub: t('relativeDay.tomorrow') } : {}),
  };
};

/** « Priorité 4 », puis « Basse » dessous. */
export const priorityGroupLabel = (priority: number): TaskGroupLabel => ({
  label: translator('portfolio').t('taskTable.priorityGroup', { level: priority }),
  sub: priorityLabelOf(priority).split(' · ')[1],
  dot: PRIORITY_META[priority]?.dot,
});
