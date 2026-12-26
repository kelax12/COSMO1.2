// Ce que la revue lit et calcule pour le périmètre choisi. Aucun calcul
// parallèle : les chiffres viennent des helpers de l'Aperçu et des Projets.
import { useMemo, useState } from 'react';
import {
  useOrgActivity, useTeamProjects, useTeamProjectTaskStats, useTeamProjectTeams, useTeamTaskWorkingSet, TEAM_TASKS_READ_LIMIT,
  type TeamProject, type TeamTask,
} from '@/modules/team-projects';
import { useOrgTeams, useOrgTeamMembers } from '@/modules/org-teams';
import { useKRProjects, useTeamOKRs } from '@/modules/team-okrs';
import type { OrgMember } from '@/modules/organizations';
import { overlaps, useOrgAbsences, type OrgAbsence, type Period } from '@/modules/org-absences';
import { periodBounds, toDayKey } from '@/modules/org-reports';
import { buildWeeklyReview, projectRisks, reviewWindow, scopeReview, type ReviewScope } from './weekly-review.helpers';
import { teamsOfProject } from './team-audience.helpers';
import { weekLoad } from './my-work.helpers';
import { averageOkrPercent } from './okr-execution.helpers';
import { useOkrExecution } from './use-okr-execution';

/** `team:<id>` / `project:<id>` ; tout le reste vaut l'entreprise entière. */
export const scopeFromValue = (value: string): ReviewScope => {
  if (value.startsWith('team:')) return { kind: 'team', teamId: value.slice(5) };
  if (value.startsWith('project:')) return { kind: 'project', projectId: value.slice(8) };
  return { kind: 'base' };
};

/** Absents d'ici dimanche avec du travail dû : la surcharge, elle, est listée à part. */
const absentWithWork = (
  members: OrgMember[], absences: OrgAbsence[], tasks: TeamTask[], period: Period, listed: Set<string>, now: Date,
): OrgMember[] =>
  members.filter((m) => {
    if (listed.has(m.userId)) return false;
    if (!absences.some((a) => a.userId === m.userId && overlaps(a, period))) return false;
    return weekLoad(tasks.filter((t) => !t.completed && t.assigneeIds.includes(m.userId)), now).tasks > 0;
  });

/** Lecture sans valeur : jamais affichée comme une liste vide. */
interface Read { isLoadingError: boolean; refetch: () => unknown }

function useScopedWork(orgId: string, allMembers: OrgMember[], scope: ReviewScope, since: string) {
  const tasksQuery = useTeamTaskWorkingSet(orgId, since);
  const projectsQuery = useTeamProjects(orgId);
  const teamsQuery = useOrgTeams(orgId);
  const membershipsQuery = useOrgTeamMembers(orgId);
  const projectTeamsQuery = useTeamProjectTeams(orgId);
  const { data: projects = [], isLoading: loadingProjects } = projectsQuery;
  const { data: teams = [] } = teamsQuery;
  const { data: memberships = [] } = membershipsQuery;
  const { data: projectTeams = [] } = projectTeamsQuery;
  const allTasks = tasksQuery.data;

  const liveProjects = useMemo(() => projects.filter((p) => !p.archivedAt && !p.isTemplate), [projects]);
  const { tasks, members } = useMemo(() => {
    const archived = new Set(projects.filter((p) => p.archivedAt).map((p) => p.id));
    return scopeReview({
      scope,
      tasks: (allTasks ?? []).filter((t) => t.completed || !archived.has(t.projectId)),
      members: allMembers,
      memberships,
      teamsOfProject: (projectId) => {
        const project = projects.find((p) => p.id === projectId);
        return project ? teamsOfProject(project, projectTeams) : new Set<string>();
      },
    });
  }, [scope, allTasks, allMembers, memberships, projects, projectTeams]);
  const scopedProjects = useMemo((): TeamProject[] => {
    if (scope.kind === 'base') return liveProjects;
    if (scope.kind === 'project') return liveProjects.filter((p) => p.id === scope.projectId);
    return liveProjects.filter((p) => teamsOfProject(p, projectTeams).has(scope.teamId));
  }, [scope, liveProjects, projectTeams]);

  return {
    tasks, members, projects, liveProjects, scopedProjects, teams,
    truncated: (allTasks?.length ?? 0) >= TEAM_TASKS_READ_LIMIT,
    isLoading: tasksQuery.isLoading || loadingProjects,
    tasksFailed: tasksQuery.isError,
    refetchTasks: tasksQuery.refetch,
    reads: [projectsQuery, teamsQuery, membershipsQuery, projectTeamsQuery] as Read[],
  };
}

export function useReviewData(orgId: string, allMembers: OrgMember[], scopeValue: string) {
  // Bornes STABLES : elles entrent dans les clés de cache.
  const [now] = useState(() => new Date());
  const since = useMemo(() => reviewWindow(now).lastWeekStart.toISOString(), [now]);
  const scope = useMemo(() => scopeFromValue(scopeValue), [scopeValue]);
  const today = toDayKey(now);
  const week = periodBounds('week', today);

  const { reads: workReads, tasksFailed, refetchTasks, ...work } = useScopedWork(orgId, allMembers, scope, since);
  const activityQuery = useOrgActivity(orgId, since);
  const okrsQuery = useTeamOKRs(orgId);
  const okrExec = useOkrExecution(orgId);
  const absencesQuery = useOrgAbsences(orgId);
  const { data: activity = [], isLoading: loadingActivity } = activityQuery;
  const { data: okrs = [] } = okrsQuery;
  const { data: absences = [] } = absencesQuery;
  // Mêmes caches que `useOkrExecution`, lus ici pour leur état d'erreur.
  const failed = [...workReads, activityQuery, okrsQuery, absencesQuery, useKRProjects(orgId), useTeamProjectTaskStats(orgId)]
    .filter((read) => read.isLoadingError);

  const { tasks, members, scopedProjects } = work;
  const review = useMemo(() => buildWeeklyReview(tasks, members, activity, now), [tasks, members, activity, now]);
  const risks = useMemo(() => projectRisks(scopedProjects, tasks, now), [scopedProjects, tasks, now]);
  const listed = new Set(review.overloaded.map((m) => m.userId));

  return {
    ...work,
    isLoading: work.isLoading || loadingActivity,
    isError: tasksFailed || failed.length > 0,
    refetch: () => {
      if (tasksFailed) void refetchTasks();
      failed.forEach((read) => void read.refetch());
    },
    now, week, scope, review, risks,
    okrPercent: scope.kind === 'base' && okrs.length > 0 ? averageOkrPercent(okrs, okrExec) : null,
    absent: absentWithWork(members, absences, tasks, { startDay: today, endDay: week.to }, listed, now),
  };
}

export type ReviewData = ReturnType<typeof useReviewData>;
