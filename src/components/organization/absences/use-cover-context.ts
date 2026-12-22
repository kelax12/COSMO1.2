// Tout ce qu'il faut lire pour savoir quoi couvrir, et par qui.
import { useCallback, useMemo } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useMyOrgPermissions, useOrgMembers, type OrgMember } from '@/modules/organizations';
import { useOrgTeamMembers } from '@/modules/org-teams';
import { useOrgSettings } from '@/modules/org-config';
import {
  useTeamProjectMembers, useTeamProjects, useTeamProjectTeams, useTeamTaskSlice, type TeamTask,
} from '@/modules/team-projects';
import {
  coverItems, useOpenTaskCounts, useOrgAbsences, type CoverItem, type OrgAbsence, type Period, type ReplacementContext,
} from '@/modules/org-absences';
import { todayKeyInTz } from '@/lib/timezone';

const WEEKDAYS = [1, 2, 3, 4, 5];

export interface CoverData {
  isLoading: boolean;
  failed: boolean;
  retry: () => void;
  isAdmin: boolean;
  members: OrgMember[];
  workDays: number[];
  itemsFor: (period: Period, previous?: Period | null) => CoverItem[];
  contextFor: (startDay: string) => ReplacementContext;
  /** Sinon la ligne passe par les administrateurs. */
  canReassign: (item: CoverItem) => boolean;
}

export function useCoverData(orgId: string, absentId: string): CoverData {
  const { user } = useAuth();
  const members = useOrgMembers(orgId);
  const absentTasks = useTeamTaskSlice(orgId, { assigneeId: absentId, completed: false, orderBy: 'deadline' });
  const openTasks = useTeamTaskSlice(orgId, { completed: false });
  const projects = useTeamProjects(orgId);
  const teamMembers = useOrgTeamMembers(orgId);
  const projectMembers = useTeamProjectMembers(orgId);
  const projectTeams = useTeamProjectTeams(orgId);
  const counts = useOpenTaskCounts(orgId);
  const absences = useOrgAbsences(orgId);
  const settings = useOrgSettings(orgId);
  const { can, canAssign, isLoading: permsLoading } = useMyOrgPermissions(orgId);

  // Les réglages et la charge ont un repli ; le reste changerait la proposition.
  const needed = [members, absentTasks, openTasks, projects, teamMembers, projectMembers, projectTeams, absences];
  const isLoading = permsLoading || counts.isLoading || settings.isLoading || needed.some((q) => q.isLoading);
  const failed = needed.some((q) => q.isError);

  const taskById = useMemo(() => new Map((absentTasks.data ?? []).map((t) => [t.id, t])), [absentTasks.data]);

  const itemsFor = useCallback((period: Period, previous?: Period | null) => coverItems({
    ...period, previous, userId: absentId, tasks: absentTasks.data ?? [], projects: projects.data ?? [], today: todayKeyInTz(),
  }), [absentId, absentTasks.data, projects.data]);

  const contextFor = useCallback((startDay: string): ReplacementContext => ({
    absentId, startDay,
    members: members.data ?? [], teamMembers: teamMembers.data ?? [], projects: projects.data ?? [],
    projectMembers: projectMembers.data ?? [], projectTeams: projectTeams.data ?? [],
    openTasks: openTasks.data ?? [], openCounts: counts.data ?? new Map<string, number>(),
    absences: absences.data ?? ([] as OrgAbsence[]), canAssign,
  }), [absentId, members.data, teamMembers.data, projects.data, projectMembers.data, projectTeams.data,
    openTasks.data, counts.data, absences.data, canAssign]);

  // Miroir du WITH CHECK de `team_tasks_update` : une fois la tâche confiée, on
  // n'en est plus l'assigné, donc être assigné ne suffit pas.
  const canReassign = useCallback((item: CoverItem) => {
    if (item.kind === 'project') return can['project.edit'];
    const task: TeamTask | undefined = taskById.get(item.id);
    const role = projectMembers.data?.find((m) => m.projectId === item.projectId && m.userId === user?.id)?.role;
    const mayEdit = can['task.editAny'] || task?.createdBy === user?.id || role === 'lead' || role === 'contributor';
    return mayEdit && (members.data ?? []).some((m) => m.userId !== absentId && canAssign(m.userId));
  }, [can, canAssign, taskById, projectMembers.data, members.data, user?.id, absentId]);

  return {
    isLoading, failed,
    retry: () => needed.forEach((q) => { if (q.isError) void q.refetch(); }),
    isAdmin: members.data?.find((m) => m.userId === user?.id)?.role === 'admin',
    members: members.data ?? [],
    workDays: settings.data?.workDays ?? WEEKDAYS,
    itemsFor, contextFor, canReassign,
  };
}
