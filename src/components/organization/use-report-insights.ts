import { useMemo } from 'react';
import {
  addDays,
  aggregateReports,
  blockedTasks,
  comparePeriods,
  comparisonWindows,
  fromDayKey,
  idleTasks,
  lateness,
  median,
  openTasksInScope,
  pendingValidations,
  useActivityReports,
  type DailyActivityReport,
  type DayRange,
  type Delta,
  type Journal,
  type Lateness,
  type PeriodComparison,
  type ReportPeriodKind,
  type ReportScope,
  type StuckItem,
} from '@/modules/org-reports';
import { useOrgTeamMembers } from '@/modules/org-teams';
import {
  TEAM_TASKS_READ_LIMIT,
  useOrgActivity,
  useTeamProjects,
  useTeamProjectTeams,
  useTeamTaskSlice,
  type TeamTask,
} from '@/modules/team-projects';

/** Profondeur du journal lu pour dater un blocage ou une attente. */
const JOURNAL_DAYS = 180;
/** Plafond de `getOrgActivity` : atteint, le journal est coupé. */
const JOURNAL_LIMIT = 500;

export interface ReportInsights {
  /** `null` tant que la période précédente se charge ou a échoué. */
  comparison: PeriodComparison | null;
  /** `null` : retard non calculable (tâche illisible, liste coupée). */
  delay: { current: Lateness; change: Delta | null } | null;
  blocked: StuckItem[] | null;
  validations: StuckItem[] | null;
  validationWait: number | null;
  idle: StuckItem[] | null;
  /** La lecture des tâches a atteint son plafond. */
  truncated: boolean;
  projectNames: Map<string, string>;
}

/** Retard médian de la période, et son écart avec la précédente quand les deux existent. */
function delayOf(
  days: DailyActivityReport[],
  previousDays: DailyActivityReport[] | undefined,
  range: DayRange,
  comparison: PeriodComparison | null,
  tasks: TeamTask[],
): ReportInsights['delay'] {
  const report = aggregateReports(days, range.from, range.to);
  const current = report.truncated ? null : lateness(report.tasks, tasks);
  if (!current) return null;
  return { current, change: delayChange(days, previousDays, comparison, tasks) };
}

function delayChange(
  days: DailyActivityReport[],
  previousDays: DailyActivityReport[] | undefined,
  comparison: PeriodComparison | null,
  tasks: TeamTask[],
): Delta | null {
  if (!comparison?.tasks || !previousDays) return null;
  const median = (reports: DailyActivityReport[], window: DayRange) =>
    lateness(aggregateReports(reports, window.from, window.to).tasks, tasks)?.median ?? null;
  const a = median(days, comparison.windows.current);
  const b = median(previousDays, comparison.windows.previous);
  // Comparé seulement si les deux côtés ont un retard médian.
  return a === null || b === null ? null : { current: a, previous: b, delta: Math.round((a - b) * 10) / 10 };
}

/**
 * Comparaison à la période précédente (J1) et « Ce qui coince » (J2). Tout est
 * lu avec les droits de la personne : la RLS décide de ce qui entre.
 */
export function useReportInsights(
  orgId: string,
  scope: ReportScope | null,
  kind: ReportPeriodKind,
  range: DayRange,
  today: string,
  days: DailyActivityReport[],
): ReportInsights {
  const { from, to } = range;
  const windows = comparisonWindows(kind, range, today);
  // Les fenêtres se prennent au DÉBUT de la période précédente.
  const previousFrom = windows.previous.from;
  const previous = useActivityReports(orgId, scope, previousFrom, windows.previous.to);

  const workFilters = useMemo(
    () => ({ openOrCompletedSince: fromDayKey(previousFrom).toISOString() }),
    [previousFrom],
  );
  const work = useTeamTaskSlice(orgId, workFilters);
  const comparison = useMemo(
    () => (previous.data ? comparePeriods(kind, { from, to }, today, days, previous.data) : null),
    [previous.data, kind, from, to, today, days],
  );
  const truncated = (work.data?.length ?? 0) >= TEAM_TASKS_READ_LIMIT;
  const delay = useMemo(
    () => (work.data && !truncated ? delayOf(days, previous.data, { from, to }, comparison, work.data) : null),
    [work.data, truncated, days, previous.data, from, to, comparison],
  );
  const stuck = useStuck(orgId, scope, today, truncated ? undefined : work.data);

  return { comparison, delay, truncated, ...stuck };
}

/** L'état d'aujourd'hui : blocages, validations, tâches immobiles. */
function useStuck(orgId: string, scope: ReportScope | null, today: string, work: TeamTask[] | undefined) {
  const journalSince = useMemo(() => fromDayKey(addDays(today, -JOURNAL_DAYS)).toISOString(), [today]);
  // Lectures ciblées : filtrées par le serveur, elles ne sont pas coupées
  // quand l'ensemble de travail l'est.
  const { data: blocked } = useTeamTaskSlice(orgId, BLOCKED);
  const { data: review } = useTeamTaskSlice(orgId, REVIEW);
  const { data: activity } = useOrgActivity(orgId, journalSince);
  const { data: projects } = useTeamProjects(orgId);
  const { data: projectTeams } = useTeamProjectTeams(orgId);
  const { data: teamMembers } = useOrgTeamMembers(orgId);

  return useMemo(() => {
    const projectNames = new Map((projects ?? []).map((p) => [p.id, p.name]));
    const journal: Journal = {
      entries: activity ?? [],
      since: journalSince,
      complete: !!activity && activity.length < JOURNAL_LIMIT,
    };
    const scoped = (tasks: TeamTask[] | undefined) =>
      scope && tasks && projects && projectTeams && teamMembers
        ? openTasksInScope(tasks, scope, { projects, projectTeams, teamMembers })
        : null;
    const blockedOpen = scoped(blocked);
    const reviewOpen = scoped(review);
    const workOpen = scoped(work);
    const validations = reviewOpen && pendingValidations(reviewOpen, journal, today);
    return {
      blocked: blockedOpen && blockedTasks(blockedOpen, journal, today),
      validations,
      validationWait: median((validations ?? []).flatMap((v) => (v.days === null ? [] : [v.days]))),
      idle: workOpen && idleTasks(workOpen, today),
      projectNames,
    };
  }, [work, blocked, review, activity, journalSince, today, scope, projects, projectTeams, teamMembers]);
}

const BLOCKED = { status: 'blocked' as const };
const REVIEW = { status: 'review' as const };
