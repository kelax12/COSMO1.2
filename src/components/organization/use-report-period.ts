import { useMemo, useState } from 'react';
import {
  addDays,
  aggregateReports,
  fromDayKey,
  periodBounds,
  MAX_REPORT_DAYS,
  type DayRange,
  type ReportPeriodKind,
  type ReportScope,
} from '@/modules/org-reports';
import type { OrgMember } from '@/modules/organizations';
import { useTeamTaskSlice } from '@/modules/team-projects';
import { useReportDays } from './use-live-report-day';

type CurrentWeek = 'loading' | 'empty' | 'busy';

/** La semaine en cours a-t-elle quelque chose à montrer ? */
function useCurrentWeek(
  orgId: string,
  scope: ReportScope | null,
  today: string,
  members: OrgMember[],
  needed: boolean,
): CurrentWeek {
  const { from, to } = periodBounds('week', today);
  const { days, isLoading, isError } = useReportDays(orgId, scope, from, to, members);
  // Même lecture que la journée en direct (même clé) : sans elle, « vide » se
  // dirait avant que les tâches du jour soient arrivées.
  const filters = useMemo(() => ({ openOrCompletedSince: fromDayKey(today).toISOString() }), [today]);
  const live = useTeamTaskSlice(orgId, filters);

  return useMemo(() => {
    if (!needed || !scope || isError || live.isError) return 'busy';
    if (isLoading || live.isLoading) return 'loading';
    const week = aggregateReports(days, from, to);
    const done = week.tasks.length + week.projects.length + week.krs.length + week.events.length;
    return done === 0 && week.teams.every((t) => t.tasksDone === 0) ? 'empty' : 'busy';
  }, [needed, scope, isError, live.isError, isLoading, live.isLoading, days, from, to]);
}

/** Plage libre, remise dans l'ordre et bornée à un an (au-delà la requête couperait en silence). */
const customBounds = (custom: DayRange): DayRange => {
  const [a, b] = custom.from <= custom.to ? [custom.from, custom.to] : [custom.to, custom.from];
  const floor = addDays(b, -(MAX_REPORT_DAYS - 1));
  return { from: a < floor ? floor : a, to: b };
};

/**
 * La période affichée. Tant que la personne n'a pas choisi de date, une semaine
 * en cours vide laisse la place à la dernière semaine complète (J4).
 */
export function useReportPeriod(orgId: string, scope: ReportScope | null, today: string, members: OrgMember[]) {
  const [kind, setKind] = useState<ReportPeriodKind>('week');
  const [picked, setAnchor] = useState<string | null>(null);
  const [custom, setCustom] = useState({ from: addDays(today, -13), to: today });

  const auto = kind === 'week' && picked === null;
  const currentWeek = useCurrentWeek(orgId, scope, today, members, auto);
  const openedPrevious = auto && currentWeek === 'empty';
  const anchor = picked ?? (openedPrevious ? addDays(today, -7) : today);
  const { from, to } = useMemo(
    () => (kind === 'custom' ? customBounds(custom) : periodBounds(kind, anchor)),
    [kind, anchor, custom],
  );

  return {
    kind, anchor, custom, from, to, openedPrevious,
    loading: auto && currentWeek === 'loading',
    setKind, setAnchor, setCustom,
  };
}
