import { useMemo } from 'react';
import {
  addDays,
  blockedTasks,
  fromDayKey,
  openTasksInScope,
  pendingValidations,
  type Journal,
  type ReportScope,
  type StuckItem,
} from '@/modules/org-reports';
import { useOrgTeamMembers } from '@/modules/org-teams';
import {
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
  /** `null` tant que les tâches et le périmètre se chargent. */
  blocked: StuckItem[] | null;
  validations: StuckItem[] | null;
  projectNames: Map<string, string>;
}

const BLOCKED = { status: 'blocked' as const };
const REVIEW = { status: 'review' as const };

/**
 * « Ce qui bloque » aujourd'hui : blocages et validations en attente. Tout est
 * lu avec les droits de la personne : la RLS décide de ce qui entre.
 */
export function useReportInsights(orgId: string, scope: ReportScope | null, today: string): ReportInsights {
  const journalSince = useMemo(() => fromDayKey(addDays(today, -JOURNAL_DAYS)).toISOString(), [today]);
  // Lectures ciblées : filtrées par le serveur.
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
    return {
      blocked: blockedOpen && blockedTasks(blockedOpen, journal, today),
      validations: reviewOpen && pendingValidations(reviewOpen, journal, today),
      projectNames,
    };
  }, [blocked, review, activity, journalSince, today, scope, projects, projectTeams, teamMembers]);
}
