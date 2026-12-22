// ═══════════════════════════════════════════════════════════════════
// ORG-REPORTS MODULE - Construction d'une journée (fonctions pures)
//
// Miroir de `build_org_activity_report` (mig. 202). Sert à deux choses : la
// démo recompose ses journées passées, et les DEUX modes comptent la journée
// en cours en direct (elle n'est figée qu'à minuit).
// ═══════════════════════════════════════════════════════════════════

import type { OrgTeam, OrgTeamMember } from '@/modules/org-teams';
import type { TeamOKR } from '@/modules/team-okrs';
import type { TeamProject, TeamProjectTaskStats, TeamProjectTeam, TeamTask } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import type { ActivityReportPayload, DailyActivityReport, ReportScope } from './types';
import { toDayKey } from './aggregate';

export interface DaySources {
  tasks: TeamTask[];
  projects: TeamProject[];
  teams: OrgTeam[];
  teamMembers: OrgTeamMember[];
  okrs: TeamOKR[];
  members: OrgMember[];
  /** Équipes associées à un projet (mig. 164). */
  projectTeams?: TeamProjectTeam[];
  /**
   * Comptes serveur par projet, pour la journée EN COURS quand `tasks` n'est
   * qu'un extrait (ouvertes + terminées du jour).
   */
  projectStats?: TeamProjectTaskStats[];
  /** Qui a terminé quoi, d'après le journal : taskId → userId. */
  actorOf?: Map<string, string>;
}

const pct = (done: number, total: number) => (total > 0 ? Math.round((100 * done) / total) : 0);
const dayOf = (iso: string | null | undefined) => (iso ? toDayKey(new Date(iso)) : null);

export function buildDayPayload(day: string, scope: ReportScope, src: DaySources): ActivityReportPayload {
  const { tasks, projects, teams, teamMembers, okrs, members, projectTeams = [], projectStats, actorOf } = src;
  const nameOf = new Map(members.map((m) => [m.userId, m.displayName]));
  const projectOf = new Map(projects.map((p) => [p.id, p]));
  const statsOf = projectStats ? new Map(projectStats.map((s) => [s.projectId, s])) : null;
  const teamId = scope.kind === 'team' ? scope.teamId : null;
  const inTeam = (tid: string) => new Set(teamMembers.filter((tm) => tm.teamId === tid).map((tm) => tm.userId));
  const projectsOfTeam = (tid: string) => new Set([
    ...projects.filter((p) => p.teamId === tid).map((p) => p.id),
    ...projectTeams.filter((pt) => pt.teamId === tid).map((pt) => pt.projectId),
  ]);
  const scopeMembers = teamId ? inTeam(teamId) : null;
  const teamProjectIds = teamId ? projectsOfTeam(teamId) : null;
  const scopeProjects = projects.filter((p) => !p.isTemplate && (!teamProjectIds || teamProjectIds.has(p.id)));
  const scopeOkrs = okrs.filter((o) => !teamId || o.teamIds.includes(teamId));
  const byOf = (t: TeamTask) => actorOf?.get(t.id) ?? t.assigneeIds[0] ?? t.createdBy;

  const done = tasks.filter((t) => t.completed && dayOf(t.completedAt) === day);
  const scoped = done.filter((t) => !teamId || teamProjectIds?.has(t.projectId) || scopeMembers?.has(byOf(t)));

  return {
    version: 1,
    tasks: scoped.map((t) => {
      const p = projectOf.get(t.projectId);
      const by = byOf(t);
      return {
        id: t.id,
        name: t.name,
        projectId: t.projectId,
        projectName: p?.name ?? null,
        projectColor: p?.color ?? null,
        byId: by,
        byName: nameOf.get(by) ?? null,
        at: t.completedAt ?? `${day}T12:00:00`,
      };
    }),
    projects: scopeProjects.flatMap((p) => {
      const own = tasks.filter((t) => t.projectId === p.id);
      const completedToday = own.filter((t) => t.completed && dayOf(t.completedAt) === day).length;
      const stats = statsOf?.get(p.id);
      const total = stats?.total ?? own.length;
      if (completedToday === 0 || total === 0) return [];
      // État à la fin de CETTE journée : une tâche terminée plus tard n'y compte pas.
      const doneAtEnd = stats?.completed
        ?? own.filter((t) => t.completed && (dayOf(t.completedAt) ?? '') <= day).length;
      return [{
        id: p.id,
        name: p.name,
        color: p.color,
        done: doneAtEnd,
        total,
        completedToday,
        before: pct(Math.max(0, doneAtEnd - completedToday), total),
        after: pct(doneAtEnd, total),
      }];
    }),
    krs: scopeOkrs.flatMap((o) => o.keyResults
      .filter((k) => k.completed && dayOf(k.completedAt) === day)
      .map((k) => ({
        id: k.id,
        title: k.title,
        okrTitle: o.title,
        unit: k.unit ?? null,
        value: k.currentValue,
        target: k.targetValue,
        before: null,
        after: 100,
        completed: true,
      }))),
    events: [],
    teams: teamId ? [] : teams.map((t) => {
      const ids = inTeam(t.id);
      const projectIds = projectsOfTeam(t.id);
      return {
        id: t.id,
        name: t.name,
        color: t.color,
        tasksDone: done.filter((d) => projectIds.has(d.projectId) || ids.has(byOf(d))).length,
      };
    }),
    truncated: false,
  };
}

/**
 * Ajoute la journée en cours, comptée en direct. Une journée déjà figée gagne
 * toujours ; une journée sans rien de fait n'est pas ajoutée.
 */
export function withLiveDay(frozen: DailyActivityReport[], live: DailyActivityReport | null): DailyActivityReport[] {
  if (!live || frozen.some((r) => r.day === live.day)) return frozen;
  const { tasks, projects, krs } = live.payload;
  return tasks.length + projects.length + krs.length === 0 ? frozen : [...frozen, live];
}
