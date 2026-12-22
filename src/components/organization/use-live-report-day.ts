import { useMemo } from 'react';
import {
  buildDayPayload, fromDayKey, toDayKey, useActivityReports, withLiveDay,
  type DailyActivityReport, type ReportScope,
} from '@/modules/org-reports';
import { useOrgTeams, useOrgTeamMembers } from '@/modules/org-teams';
import type { OrgMember } from '@/modules/organizations';
import {
  useOrgActivity, useTeamProjects, useTeamProjectTaskStats, useTeamProjectTeams, useTeamTaskSlice,
} from '@/modules/team-projects';
import { useTeamOKRs } from '@/modules/team-okrs';

/** Les journées d'une période : les closes figées, celle en cours en direct. */
export function useReportDays(orgId: string, scope: ReportScope | null, from: string, to: string, members: OrgMember[]) {
  const query = useActivityReports(orgId, scope, from, to);
  const today = toDayKey(new Date());
  const live = useLiveReportDay(orgId, scope, from <= today && today <= to ? today : null, members);
  const days = useMemo(() => withLiveDay(query.data ?? [], live), [query.data, live]);
  return { days, isLoading: query.isLoading, isError: query.isError, refetch: query.refetch };
}

/**
 * La journée en cours d'un rapport, comptée dans le navigateur avec ce que le
 * lecteur a le droit de voir (les journées closes viennent du serveur). Les
 * événements du jour n'y sont pas : l'agenda des membres n'est pas lisible ici.
 * `day` nul = la période affichée est close, rien n'est lu pour les tâches.
 */
function useLiveReportDay(
  orgId: string,
  scope: ReportScope | null,
  day: string | null,
  members: OrgMember[],
): DailyActivityReport | null {
  const since = useMemo(() => (day ? fromDayKey(day).toISOString() : null), [day]);
  const filters = useMemo(() => (since ? { openOrCompletedSince: since } : {}), [since]);
  const { data: tasks } = useTeamTaskSlice(orgId, filters, { enabled: !!since });
  const { data: activity } = useOrgActivity(since ? orgId : undefined, since ?? '');
  const { data: projects } = useTeamProjects(orgId);
  const { data: projectStats } = useTeamProjectTaskStats(orgId);
  const { data: projectTeams } = useTeamProjectTeams(orgId);
  const { data: teams } = useOrgTeams(orgId);
  const { data: teamMembers } = useOrgTeamMembers(orgId);
  const { data: okrs } = useTeamOKRs(orgId);

  return useMemo(() => {
    if (!day || !scope || !tasks) return null;
    // Journal trié du plus récent au plus ancien : la première entrée gagne.
    const actorOf = new Map<string, string>();
    for (const a of activity ?? []) {
      if (a.field === 'status' && a.newValue === 'done' && a.actorId && !actorOf.has(a.taskId)) {
        actorOf.set(a.taskId, a.actorId);
      }
    }
    return {
      day,
      payload: buildDayPayload(day, scope, {
        tasks,
        members,
        actorOf,
        projects: projects ?? [],
        projectStats: projectStats ?? [],
        projectTeams: projectTeams ?? [],
        teams: teams ?? [],
        teamMembers: teamMembers ?? [],
        okrs: okrs ?? [],
      }),
    };
  }, [day, scope, tasks, activity, projects, projectStats, projectTeams, teams, teamMembers, okrs, members]);
}
