// ═══════════════════════════════════════════════════════════════════
// Votre activité (mig. 270, lot 5, maquettes 403 et 404).
//
// Onglet privé du profil : le rapport de la semaine EXISTANT
// (`WeeklyReportView`, mig. 268), semaine en cours et semaines précédentes
// par flèches. Aucun partage, aucune chronologie (décisions d'Axel).
//
// Une semaine passée se calcule comme la semaine en cours, avec son dimanche
// pour « maintenant » (toutes ses cases sont écoulées). OKR : acquis au début
// de la semaine et gagné pendant, reconstruits depuis `kr_completions`
// (`okrProgressSplit`) ; la liste suit l'état terminé d'aujourd'hui.
// ═══════════════════════════════════════════════════════════════════
import React, { useMemo, useState } from 'react';
import { addDays, addWeeks } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { useHabits } from '@/modules/habits';
import { useKRCompletions } from '@/modules/kr-completions';
import { useOkrs } from '@/modules/okrs';
import { useTasks, useTaskSubset } from '@/modules/tasks';
import { buildWeeklySnapshot, weekStartOf } from '@/modules/weekly-share';
import { okrProgressSplit } from '@/pages/statistics/okr-progress';
import ActivityReport, { type ActivityOkr } from './ActivityReport';

/** OKR montrés, comme le rapport hebdo. */
const MAX_OKRS = 8;
const NO_TIME = new Map<string, number>();

/** Profondeur des flèches : au-delà, l'historique des habitudes n'est plus garanti (fenêtre de 400 jours, mig. 119). */
const MAX_WEEKS_BACK = 52;

const ActivityTab: React.FC = () => {
  const { t } = useT('profile');
  const [offset, setOffset] = useState(0); // 0 = semaine en cours, -1 = précédente…

  const weekStart = useMemo(() => addWeeks(weekStartOf(new Date()), offset), [offset]);
  // Semaine en cours : maintenant ; semaine passée : son dimanche soir.
  const reference = useMemo(
    () => (offset === 0 ? new Date() : new Date(addDays(weekStart, 7).getTime() - 1)),
    [offset, weekStart],
  );

  const { data: workingSet = [] } = useTasks();
  // Terminées dans la semaine affichée : requête dédiée, le jeu de travail ne garde pas tout l'historique.
  const { data: completedInWeek = [] } = useTaskSubset({
    completedSince: weekStart.toISOString(),
    completedBefore: addDays(weekStart, 7).toISOString(),
  });
  const { data: habits = [] } = useHabits();
  const { data: okrs = [] } = useOkrs();
  const { data: krCompletions = [] } = useKRCompletions();

  const snapshot = useMemo(() => {
    const byId = new Map(workingSet.map((task) => [task.id, task]));
    for (const task of completedInWeek) byId.set(task.id, task);
    return buildWeeklySnapshot({ tasks: [...byId.values()], habits, okrs, now: reference, showNames: true });
  }, [workingSet, completedInWeek, habits, okrs, reference]);

  // Avancement à la fin de la semaine et au début : chacun = aujourd'hui moins
  // les reps journalisées depuis ce moment-là.
  const okrRows = useMemo<ActivityOkr[]>(() => {
    const now = new Date();
    const atEnd = okrProgressSplit(reference, now, krCompletions, okrs, NO_TIME);
    const atStart = okrProgressSplit(weekStart, now, krCompletions, okrs, NO_TIME);
    return okrs
      .map((o, i) => {
        const progress = offset === 0 ? atEnd[i].progress : atEnd[i].progressBefore;
        return { id: o.id, title: o.title, progress, before: Math.min(atStart[i].progressBefore, progress), completed: o.completed };
      })
      .filter((o) => !o.completed || o.progress > o.before)
      .slice(0, MAX_OKRS)
      .map(({ completed: _completed, ...row }) => row);
  }, [okrs, krCompletions, reference, weekStart, offset]);

  const fmt = (d: Date) => formatDate(d, { day: 'numeric', month: 'long' });
  const label = offset === 0
    ? t('activity.thisWeek')
    : t('activity.week', { from: fmt(weekStart), to: fmt(addDays(weekStart, 6)) });

  const arrow = 'h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] disabled:opacity-40 disabled:pointer-events-none';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className={arrow}
          onClick={() => setOffset((o) => o - 1)}
          disabled={offset <= -MAX_WEEKS_BACK}
          aria-label={t('activity.previous')}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <p className="text-sm font-semibold text-[rgb(var(--color-text-primary))]" aria-live="polite">{label}</p>
        <button
          type="button"
          className={arrow}
          onClick={() => setOffset((o) => Math.min(0, o + 1))}
          disabled={offset === 0}
          aria-label={t('activity.next')}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      <ActivityReport snapshot={snapshot} okrs={okrRows} />
    </div>
  );
};

export default ActivityTab;
