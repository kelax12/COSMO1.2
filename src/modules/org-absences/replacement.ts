// ORG-ABSENCES : qui prend le relais. Règle pure : la proposition
// du lot 9 (« absences et relais ») la donne en toutes lettres.
import { isMemberActive, type OrgMember } from '@/modules/organizations/types';
import type { OrgTeamMember } from '@/modules/org-teams';
import type { TeamProject, TeamProjectMember, TeamProjectTeam, TeamTask } from '@/modules/team-projects';
import { absenceOn } from './cover';
import type { CoverItem, OrgAbsence } from './types';

export interface ReplacementContext {
  absentId: string;
  /** Premier jour de l'absence : jour de référence d'une tâche en retard. */
  startDay: string;
  members: OrgMember[];
  teamMembers: OrgTeamMember[];
  projects: TeamProject[];
  projectMembers: TeamProjectMember[];
  projectTeams: TeamProjectTeam[];
  /** Tâches ouvertes de l'organisation : qui travaille déjà sur ce projet. */
  openTasks: TeamTask[];
  openCounts: ReadonlyMap<string, number>;
  absences: OrgAbsence[];
  canAssign: (userId: string) => boolean;
}

export type CoverChoice =
  | { type: 'person'; userId: string }
  | { type: 'postpone' }
  | { type: 'leave' }
  /** L'auteur n'a pas le droit : demandé aux administrateurs. */
  | { type: 'request' };

const teamsOf = (ctx: ReplacementContext, userId: string): Set<string> =>
  new Set(ctx.teamMembers.filter((m) => m.userId === userId).map((m) => m.teamId));

/** Jour où le remplaçant doit être là : l'échéance, ou le départ pour un retard. */
export const referenceDay = (item: CoverItem, startDay: string): string =>
  item.day < startDay ? startDay : item.day;

/** La personne et tous ceux qu'elle encadre, à tout niveau. */
function withSubtree(members: OrgMember[], userId: string): Set<string> {
  const out = new Set([userId]);
  for (const id of out) for (const m of members) if (m.managerId === id) out.add(m.userId);
  return out;
}

/** Miroir de `my_team_project_ids`, et du contrôle de `save_org_absence` (mig. 275). */
export function seesProject(
  ctx: Pick<ReplacementContext, 'members' | 'teamMembers' | 'projects' | 'projectMembers' | 'projectTeams'>,
  member: OrgMember,
  projectId: string,
): boolean {
  const project = ctx.projects.find((p) => p.id === projectId);
  if (!project) return false;
  if (member.role === 'admin' || !project.teamId) return true;
  if (ctx.projectMembers.some((m) => m.projectId === projectId && m.userId === member.userId)) return true;
  // Encadrer quelqu'un ouvre la lecture des projets de ses équipes.
  const people = withSubtree(ctx.members, member.userId);
  const teams = new Set(ctx.teamMembers.filter((m) => people.has(m.userId)).map((m) => m.teamId));
  return teams.has(project.teamId) || ctx.projectTeams.some((t) => t.projectId === projectId && teams.has(t.teamId));
}

const isPresent = (ctx: ReplacementContext, userId: string, day: string): boolean => {
  const member = ctx.members.find((m) => m.userId === userId);
  return !!member && isMemberActive(member) && !absenceOn(ctx.absences, userId, day);
};

/** Personnes proposables pour cette ligne : même projet, sinon même équipe, les moins chargées d'abord. */
export function rankReplacements(
  item: CoverItem,
  ctx: ReplacementContext,
  given: ReadonlyMap<string, number> = new Map(),
): OrgMember[] {
  const day = referenceDay(item, ctx.startDay);
  const roleOf = (id: string) =>
    ctx.projectMembers.find((m) => m.projectId === item.projectId && m.userId === id)?.role;
  const eligible = ctx.members.filter((m) =>
    m.userId !== ctx.absentId
    && !item.others.includes(m.userId)
    && roleOf(m.userId) !== 'viewer'
    && isPresent(ctx, m.userId, day)
    && (item.kind === 'project' || ctx.canAssign(m.userId))
    && seesProject(ctx, m, item.projectId));

  const onProject = new Set(ctx.openTasks.filter((t) => t.projectId === item.projectId).flatMap((t) => t.assigneeIds));
  const owner = ctx.projects.find((p) => p.id === item.projectId)?.ownerId;
  const sameProject = eligible.filter((m) => m.userId === owner || onProject.has(m.userId) || !!roleOf(m.userId));
  const absentTeams = teamsOf(ctx, ctx.absentId);
  const sameTeam = eligible.filter((m) => [...teamsOf(ctx, m.userId)].some((t) => absentTeams.has(t)));

  const load = (id: string) => (ctx.openCounts.get(id) ?? 0) + (given.get(id) ?? 0);
  return [...(sameProject.length > 0 ? sameProject : sameTeam)].sort((a, b) =>
    load(a.userId) - load(b.userId)
    || a.displayName.localeCompare(b.displayName)
    || a.userId.localeCompare(b.userId));
}

export const suggestReplacement = (
  item: CoverItem,
  ctx: ReplacementContext,
  given?: ReadonlyMap<string, number>,
): OrgMember | null => rankReplacements(item, ctx, given)[0] ?? null;

/**
 * Le choix de départ de chaque ligne. Une tâche déjà partagée avec quelqu'un de
 * présent est couverte : on la laisse. Ce qui vient d'être donné compte dans la charge.
 */
export function initialChoices(
  items: CoverItem[],
  ctx: ReplacementContext,
  canReassign: (item: CoverItem) => boolean,
): Record<string, CoverChoice> {
  const given = new Map<string, number>();
  const out: Record<string, CoverChoice> = {};
  for (const item of items) {
    if (!canReassign(item)) {
      out[item.key] = { type: 'request' };
      continue;
    }
    const day = referenceDay(item, ctx.startDay);
    const covered = item.others.some((id) => isPresent(ctx, id, day));
    const pick = covered ? null : suggestReplacement(item, ctx, given);
    if (!pick) {
      out[item.key] = { type: 'leave' };
      continue;
    }
    if (item.kind === 'task') given.set(pick.userId, (given.get(pick.userId) ?? 0) + 1);
    out[item.key] = { type: 'person', userId: pick.userId };
  }
  return out;
}
