// ═══════════════════════════════════════════════════════════════════
// Revue hebdomadaire d'équipe (item #26) — tout le calcul, testé.
//
// Le mode perso a `WeeklyCheckinModal` ; rien d'équivalent en équipe. Un
// manager qui prépare son lundi devait ouvrir Statistiques, Projets et
// Pyramide, puis recouper à la main.
//
// La différence entre une revue et un tableau de bord de plus tient à la
// dernière section : `needsArbitration` produit des DÉCISIONS cliquables, pas
// des chiffres. Le reste sert à savoir de quoi on parle avant d'arbitrer.
// ═══════════════════════════════════════════════════════════════════

import { startOfWeek, subWeeks, parseISO, isValid, format } from 'date-fns';
import type { TeamTask, TeamTaskActivity } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import { comparisonWindows, periodBounds, toDayKey } from '@/modules/org-reports';
import type { TeamProject } from '@/modules/team-projects';
import { memberWorkload, type MemberWorkload } from './team-stats.helpers';
import { isTaskOverdue } from './apercu-team.helpers';
import { isProjectAtRisk } from './project-risk.helpers';
import { workloadTone } from './my-work.helpers';

/** Une revue ne propose pas quarante décisions : au-delà, on ne décide plus. */
export const MAX_ARBITRATIONS = 10;

/** Tâche dont l'échéance a été repoussée pendant la fenêtre de revue. */
export interface SlippedTask {
  taskId: string;
  name: string;
  /** Ancienne échéance (`YYYY-MM-DD`). */
  from: string;
  /** Nouvelle échéance (`YYYY-MM-DD`). */
  to: string;
}

export interface WeeklyReview {
  completedThisWeek: number;
  /** Semaine passée, sur le MÊME nombre de jours que la semaine en cours. */
  completedLastWeek: number;
  /** Tâches dont la deadline a été repoussée dans la fenêtre. */
  slipped: SlippedTask[];
  /** Membres dont la semaine dépasse 35 h (`workloadTone`). */
  overloaded: MemberWorkload[];
  /** Tâches en retard non terminées, les plus anciennes d'abord. */
  needsArbitration: TeamTask[];
}

export interface ReviewWindow {
  thisWeekStart: Date;
  lastWeekStart: Date;
}

/**
 * Les deux semaines comparées, lundi → dimanche.
 *
 * `weekStartsOn: 1` est codé en dur, comme dans `weekBuckets` : dériver le
 * début de semaine de la locale ferait démarrer la semaine le dimanche en
 * anglais, et les chiffres de la revue changeraient d'un membre de l'équipe à
 * l'autre. Une revue d'équipe doit découper le temps de la même façon pour
 * tout le monde.
 */
export function reviewWindow(now: Date = new Date()): ReviewWindow {
  const thisWeekStart = startOfWeek(now, { weekStartsOn: 1 });
  return { thisWeekStart, lastWeekStart: subWeeks(thisWeekStart, 1) };
}

const parse = (s: string | null | undefined): Date | null => {
  if (!s) return null;
  const d = parseISO(s);
  return isValid(d) ? d : null;
};

/**
 * Terminées les jours `from` à `to` (clés locales), datées par `completedAt`.
 * MÊME définition que les Rapports (mig. 202) et les Statistiques : une tâche
 * rouverte ne compte plus.
 */
const completedOn = (tasks: TeamTask[], from: string, to: string): number =>
  tasks.filter((t) => {
    const d = t.completed ? parse(t.completedAt) : null;
    const day = d ? toDayKey(d) : '';
    return !!day && day >= from && day <= to;
  }).length;

/**
 * Une entrée du journal est-elle un REPORT d'échéance ?
 *
 * Trois cas voisins qui n'en sont pas :
 *  - `null → date` : on planifie une tâche qui n'avait pas d'échéance ;
 *  - `date → null` : on déplanifie (visible ailleurs, ce n'est pas un report) ;
 *  - `date → date antérieure` : on avance, c'est l'inverse d'un dérapage.
 *
 * La comparaison est lexicographique parce que le trigger de la mig. 094
 * écrit des dates `YYYY-MM-DD` : à format fixe, l'ordre des chaînes EST
 * l'ordre chronologique, sans parsing ni fuseau.
 */
const isPostponement = (e: TeamTaskActivity): boolean =>
  e.field === 'deadline' && !!e.oldValue && !!e.newValue && e.newValue > e.oldValue;

/** Les retards du périmètre, les plus anciens d'abord. */
export const overdueTasks = (tasks: TeamTask[], now: Date = new Date()): TeamTask[] =>
  tasks
    .filter((t) => isTaskOverdue(t, now))
    .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''));

export interface ProjectRisk {
  project: TeamProject;
  overdue: number;
  /** Date de fin dépassée. */
  endPassed: boolean;
}

const DECLARED_RANK = { off_track: 0, at_risk: 1, on_track: 2 } as const;
const rank = (r: ProjectRisk) => (r.project.health ? DECLARED_RANK[r.project.health] : 2);

/**
 * Projets non terminés et non archivés, séparés par LA règle `isProjectAtRisk` :
 * ceux qui dérapent (en difficulté, puis à risque, puis par retards), et
 * combien tiennent.
 */
export function projectRisks(
  projects: TeamProject[],
  tasks: TeamTask[],
  now: Date = new Date(),
): { atRisk: ProjectRisk[]; holding: number } {
  const live = projects.filter((p) => !p.archivedAt && !p.isTemplate && p.status !== 'done');
  const atRisk: ProjectRisk[] = [];
  for (const project of live) {
    const open = tasks.filter((t) => t.projectId === project.id && !t.completed);
    const overdue = open.filter((t) => isTaskOverdue(t, now)).length;
    if (isProjectAtRisk(project, { open: open.length, overdue }, now)) atRisk.push({ project, overdue, endPassed: !!project.dueDate && project.dueDate < format(now, 'yyyy-MM-dd') });
  }
  atRisk.sort((a, b) => rank(a) - rank(b) || b.overdue - a.overdue);
  return { atRisk, holding: live.length - atRisk.length };
}

/**
 * Construit la revue. `now` injectable (convention du projet, audit H6) : sans
 * cela les tests pourrissent avec le temps.
 *
 * `activity` est le journal de l'organisation sur la fenêtre — le composant le
 * lit déjà borné côté serveur ; ce qui passe ici est re-filtré, une donnée
 * venue du réseau n'étant pas une garantie de périmètre.
 */
export function buildWeeklyReview(
  tasks: TeamTask[],
  members: OrgMember[],
  activity: TeamTaskActivity[],
  now: Date = new Date(),
): WeeklyReview {
  const { thisWeekStart, lastWeekStart } = reviewWindow(now);

  // Semaine commencée : même nombre de jours des deux côtés (calcul du lot 12).
  // Un mardi comparé à une semaine entière affichait « -100 % ».
  const today = toDayKey(now);
  const { current, previous } = comparisonWindows('week', periodBounds('week', toDayKey(thisWeekStart)), today);
  const completedThisWeek = completedOn(tasks, current.from, current.to);
  const completedLastWeek = completedOn(tasks, previous.from, previous.to);

  // ─── 2. Ce qui a dérapé ────────────────────────────────────────────
  // Une tâche reportée trois fois est UN dérapage, pas trois : on ne garde que
  // le report le plus récent, sinon la section liste des allers-retours au
  // lieu de la situation.
  const byTask = new Map<string, { entry: TeamTaskActivity; task: TeamTask }>();
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  for (const e of activity) {
    if (!isPostponement(e)) continue;
    const at = parse(e.createdAt);
    if (!at || at < lastWeekStart) continue;
    // Sans la tâche, le dérapage n'est pas cliquable : une impasse dans une
    // section dont tout l'intérêt est de mener quelque part.
    const task = taskById.get(e.taskId);
    if (!task) continue;
    const known = byTask.get(e.taskId);
    if (known && (parse(known.entry.createdAt) ?? 0) >= at) continue;
    byTask.set(e.taskId, { entry: e, task });
  }
  const slipped: SlippedTask[] = [...byTask.values()].map(({ entry, task }) => ({
    taskId: task.id,
    name: task.name,
    from: entry.oldValue as string,
    to: entry.newValue as string,
  }));

  // ─── 3. Qui est en tension ─────────────────────────────────────────
  const overloaded = memberWorkload(tasks, members, now).filter(
    (m) => workloadTone(m.loadPercent) === 'over',
  );

  // ─── 4. Arbitrages ─────────────────────────────────────────────────
  const needsArbitration = overdueTasks(tasks, now).slice(0, MAX_ARBITRATIONS);

  return {
    completedThisWeek,
    completedLastWeek,
    slipped,
    overloaded,
    needsArbitration,
  };
}

// ─── Périmètre de la revue (audit, étape 3) ────────────
//
// « Limitée au sous-arbre, pas enregistrée. » La revue se fait désormais aussi
// PAR ÉQUIPE ou PAR PROJET, et chacune est enregistrée (mig. 162,
// `org_weekly_reviews`) pour qu'on retrouve la semaine d'avant.

export type ReviewScope =
  | { kind: 'base' }
  | { kind: 'team'; teamId: string }
  | { kind: 'project'; projectId: string };

interface ScopeInput {
  scope: ReviewScope;
  /** Tâches et membres du périmètre du lecteur : un périmètre ne l'élargit JAMAIS. */
  tasks: TeamTask[];
  members: OrgMember[];
  /** Appartenances d'équipe de l'organisation. */
  memberships: { teamId: string; userId: string }[];
  /** Équipes (principale + associées) de chaque projet. */
  teamsOfProject: (projectId: string) => Set<string>;
}

/**
 * Restreint les tâches et les membres de la revue au périmètre choisi.
 *
 * - équipe : les tâches des projets de l'équipe (principale ou associée), et
 *   les membres de l'équipe ;
 * - projet : les tâches du projet, et les personnes qui y sont assignées.
 */
export function scopeReview({ scope, tasks, members, memberships, teamsOfProject }: ScopeInput): {
  tasks: TeamTask[];
  members: OrgMember[];
} {
  if (scope.kind === 'base') return { tasks, members };
  if (scope.kind === 'project') {
    const scoped = tasks.filter((t) => t.projectId === scope.projectId);
    const ids = new Set(scoped.flatMap((t) => t.assigneeIds));
    return { tasks: scoped, members: members.filter((m) => ids.has(m.userId)) };
  }
  const teamMembers = new Set(memberships.filter((m) => m.teamId === scope.teamId).map((m) => m.userId));
  return {
    tasks: tasks.filter((t) => teamsOfProject(t.projectId).has(scope.teamId)),
    members: members.filter((m) => teamMembers.has(m.userId)),
  };
}

/** Le résumé FIGÉ qu'on enregistre : des nombres, jamais des noms (RGPD, mig. 162). */
export const reviewSummary = (review: WeeklyReview): {
  completed: number; previousCompleted: number; slipped: number; blocked: number; overloaded: number;
} => ({
  completed: review.completedThisWeek,
  previousCompleted: review.completedLastWeek,
  slipped: review.slipped.length,
  blocked: review.needsArbitration.length,
  overloaded: review.overloaded.length,
});
