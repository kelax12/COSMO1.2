import { format } from 'date-fns';
import { deadlineDayKey } from '@/lib/deadline';
import type { TeamOKR } from '@/modules/team-okrs';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeamMember } from '@/modules/org-teams';
import { loadPercent, weekLoad } from './my-work.helpers';
import { effectiveKrRatio, okrRatioPercent, type OkrExec } from './okr-execution.helpers';
import { isProjectAtRisk } from './project-risk.helpers';

/**
 * Dérivations des widgets d'équipe et d'administration de l'Aperçu
 *. Toutes PURES : elles lisent les tâches ouvertes que la
 * personne voit déjà (la RLS décide), jamais plus.
 */

const todayKey = (now: Date) => format(now, 'yyyy-MM-dd');

export const isTaskOverdue = (task: TeamTask, now: Date = new Date()): boolean => {
  const key = deadlineDayKey(task.deadline);
  return !task.completed && !!key && key < todayKey(now);
};

/**
 * « Mon équipe » : les membres des équipes dont je suis responsable, moi exclu.
 * Responsable d'aucune (admin), tout le monde sauf moi.
 */
export function myTeam(
  members: readonly OrgMember[],
  me: string,
  teamMembers: readonly OrgTeamMember[] = [],
): OrgMember[] {
  const others = members.filter((m) => m.userId !== me);
  const led = new Set(teamMembers.filter((t) => t.userId === me && t.isLead).map((t) => t.teamId));
  if (led.size === 0) return others;
  const mine = new Set(teamMembers.filter((t) => led.has(t.teamId)).map((t) => t.userId));
  return others.filter((m) => mine.has(m.userId));
}

export interface MemberLoad {
  member: OrgMember;
  open: number;
  overdue: number;
  /** Minutes estimées sur les sept prochains jours (retards compris). */
  minutes: number;
  /** 0..150 : part de la capacité hebdomadaire, bornée pour l'affichage. */
  percent: number;
}

export function teamLoad(team: readonly OrgMember[], open: readonly TeamTask[], now: Date = new Date()): MemberLoad[] {
  return team
    .map((member) => {
      const mine = open.filter((t) => !t.completed && t.assigneeIds.includes(member.userId));
      const { minutes } = weekLoad(mine, now);
      return {
        member,
        open: mine.length,
        overdue: mine.filter((t) => isTaskOverdue(t, now)).length,
        minutes,
        percent: Math.min(150, loadPercent(minutes)),
      };
    })
    .sort((a, b) => b.percent - a.percent || b.open - a.open);
}

export interface OverdueGroup {
  member: OrgMember;
  tasks: TeamTask[];
}

/** Retards de l'équipe, par personne, les plus chargées en retard d'abord. */
export function teamOverdue(team: readonly OrgMember[], open: readonly TeamTask[], now: Date = new Date()): OverdueGroup[] {
  return team
    .map((member) => ({
      member,
      tasks: open
        .filter((t) => t.assigneeIds.includes(member.userId) && isTaskOverdue(t, now))
        .sort((a, b) => deadlineDayKey(a.deadline).localeCompare(deadlineDayKey(b.deadline))),
    }))
    .filter((g) => g.tasks.length > 0)
    .sort((a, b) => b.tasks.length - a.tasks.length);
}

/**
 * En retard sur le calendrier : l'échéance est passée sans 100 %, ou le temps
 * écoulé dépasse l'avancement de plus de 20 points.
 */
export function isOkrBehind(okr: TeamOKR, exec: OkrExec, now: Date = new Date()): boolean {
  const progress = okrRatioPercent(okr.keyResults, exec.links, exec.statsById);
  if (progress >= 100 || !okr.endDate) return false;
  const end = new Date(okr.endDate).getTime();
  if (end < now.getTime()) return true;
  const start = okr.startDate ? new Date(okr.startDate).getTime() : NaN;
  if (Number.isNaN(start) || end <= start) return false;
  const elapsed = ((now.getTime() - start) / (end - start)) * 100;
  return elapsed - progress > 20;
}

export interface OkrRow {
  okr: TeamOKR;
  progress: number;
  /** À surveiller : la santé DÉCLARÉE tranche ; sans déclaration, le calendrier. */
  behind: boolean;
  /** Avancement (%) de chaque résultat clé, comme sur la carte OKR. */
  krPercent: Record<string, number>;
}

/** Les OKR, les plus en retard d'abord. `teamOnly` : seulement ceux rattachés à une équipe. */
export function okrRows(okrs: readonly TeamOKR[], teamOnly: boolean, exec: OkrExec, now: Date = new Date()): OkrRow[] {
  return okrs
    .filter((o) => !teamOnly || o.teamIds.length > 0)
    .map((okr) => ({
      okr,
      progress: okrRatioPercent(okr.keyResults, exec.links, exec.statsById),
      behind: okr.health ? okr.health !== 'on_track' : isOkrBehind(okr, exec, now),
      krPercent: Object.fromEntries(
        okr.keyResults.map((kr) => [kr.id, Math.round(effectiveKrRatio(kr, exec.links, exec.statsById) * 100)]),
      ),
    }))
    .sort((a, b) => Number(b.behind) - Number(a.behind) || a.progress - b.progress);
}

export interface RiskyProject {
  project: TeamProject;
  overdue: number;
  open: number;
  /** Ce qui le met en risque : santé déclarée et/ou retards. */
  health: TeamProject['health'];
}

/** Projets actifs à risque (règle : `isProjectAtRisk`). */
export function riskyProjects(projects: readonly TeamProject[], open: readonly TeamTask[], now: Date = new Date()): RiskyProject[] {
  return projects
    .filter((p) => !p.archivedAt && !p.isTemplate)
    .map((project) => {
      const tasks = open.filter((t) => t.projectId === project.id && !t.completed);
      return { project, open: tasks.length, overdue: tasks.filter((t) => isTaskOverdue(t, now)).length, health: project.health ?? null };
    })
    .filter((r) => isProjectAtRisk(r.project, r, now))
    .sort((a, b) => (b.health === 'off_track' ? 1 : 0) - (a.health === 'off_track' ? 1 : 0) || b.overdue - a.overdue);
}

/**
 * Widget « Projets » : TOUS les projets actifs, ceux qui ont le plus de tâches
 * en retard d'abord, puis le plus de tâches ouvertes, puis par nom.
 */
export function projectsByOverdue(projects: readonly TeamProject[], open: readonly TeamTask[], now: Date = new Date()): RiskyProject[] {
  return projects
    .filter((p) => !p.archivedAt && !p.isTemplate)
    .map((project) => {
      const tasks = open.filter((t) => t.projectId === project.id && !t.completed);
      return { project, open: tasks.length, overdue: tasks.filter((t) => isTaskOverdue(t, now)).length, health: project.health ?? null };
    })
    .sort((a, b) => b.overdue - a.overdue || b.open - a.open || a.project.name.localeCompare(b.project.name));
}

export const unassignedTasks = (open: readonly TeamTask[], activeProjectIds: ReadonlySet<string>): TeamTask[] =>
  open
    .filter((t) => !t.completed && t.assigneeIds.length === 0 && activeProjectIds.has(t.projectId))
    .sort((a, b) => (deadlineDayKey(a.deadline) || '9999').localeCompare(deadlineDayKey(b.deadline) || '9999'));
