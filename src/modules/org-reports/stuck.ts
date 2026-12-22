// ═══════════════════════════════════════════════════════════════════
// ORG-REPORTS MODULE - Ce qui coince (fonctions pures)
//
// Rien n'est deviné : une durée inconnue reste `null`, une mesure dont les
// données manquent n'est pas calculée.
// ═══════════════════════════════════════════════════════════════════

import { deadlineDayKey } from '@/lib/deadline';
import type { OrgTeamMember } from '@/modules/org-teams';
import type { TeamProject, TeamProjectTeam, TeamTask, TeamTaskActivity, TeamTaskStatus } from '@/modules/team-projects';
import { toDayKey } from './aggregate';
import { daysBetween } from './compare';
import type { ReportScope, ReportTask } from './types';

/** Au-delà, une tâche ouverte est « sans mouvement ». */
export const IDLE_DAYS = 14;

const localDay = (iso: string) => toDayKey(new Date(iso));

export const median = (values: number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(value * 10) / 10;
};

export interface Lateness {
  /** Tâches terminées qui ont une échéance. */
  dated: number;
  late: number;
  /** Retard médian des seules tâches en retard, en jours ; `null` si aucune. */
  median: number | null;
}

/**
 * Retard des tâches terminées, mesuré contre l'échéance ACTUELLE. `null` si une
 * seule d'entre elles n'est pas lisible (corbeille, droits) : une médiane sur un
 * extrait ne dirait rien.
 */
export const lateness = (done: ReportTask[], tasks: TeamTask[]): Lateness | null => {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const delays: number[] = [];
  let dated = 0;
  for (const item of done) {
    const task = byId.get(item.id);
    if (!task) return null;
    const deadline = deadlineDayKey(task.deadline);
    if (!deadline) continue;
    dated++;
    const days = daysBetween(deadline, localDay(item.at));
    if (days > 0) delays.push(days);
  }
  return { dated, late: delays.length, median: median(delays) };
};

export interface ScopeSources {
  projects: TeamProject[];
  projectTeams: TeamProjectTeam[];
  teamMembers: OrgTeamMember[];
}

/**
 * Tâches ouvertes du périmètre, hors projets archivés et modèles. Équipe : ses
 * projets (principale ou associée) et ce qui est confié à ses membres.
 */
export const openTasksInScope = (tasks: TeamTask[], scope: ReportScope, src: ScopeSources): TeamTask[] => {
  const hidden = new Set(src.projects.filter((p) => p.isTemplate || p.archivedAt).map((p) => p.id));
  const open = tasks.filter((t) => !t.completed && !hidden.has(t.projectId));
  if (scope.kind === 'org') return open;
  const members = new Set(src.teamMembers.filter((m) => m.teamId === scope.teamId).map((m) => m.userId));
  const projects = new Set([
    ...src.projects.filter((p) => p.teamId === scope.teamId).map((p) => p.id),
    ...src.projectTeams.filter((p) => p.teamId === scope.teamId).map((p) => p.projectId),
  ]);
  return open.filter((t) => projects.has(t.projectId) || t.assigneeIds.some((id) => members.has(id)));
};

export interface StuckItem {
  id: string;
  name: string;
  projectId: string;
  /** Ancienneté en jours ; `null` : inconnue. */
  days: number | null;
}

export interface Journal {
  entries: TeamTaskActivity[];
  /** Début de la fenêtre lue (ISO). */
  since: string;
  /** La lecture n'a pas été coupée : une absence d'entrée veut dire quelque chose. */
  complete: boolean;
}

/** Depuis quand la tâche porte ce statut, d'après le journal (mig. 094). */
export const statusSince = (task: TeamTask, status: TeamTaskStatus, journal: Journal): string | null => {
  let latest: TeamTaskActivity | null = null;
  for (const e of journal.entries) {
    if (e.taskId !== task.id || e.field !== 'status') continue;
    if (!latest || e.createdAt > latest.createdAt) latest = e;
  }
  if (latest) return latest.newValue === status ? latest.createdAt : null;
  // Aucun changement de statut depuis une création couverte : créée ainsi.
  return journal.complete && task.createdAt >= journal.since ? task.createdAt : null;
};

/** La plus ancienne d'abord, les durées inconnues à la fin. */
const oldestFirst = (a: StuckItem, b: StuckItem) =>
  (b.days ?? -1) - (a.days ?? -1) || a.name.localeCompare(b.name);

const item = (task: TeamTask, sinceIso: string | null, today: string): StuckItem => ({
  id: task.id,
  name: task.name,
  projectId: task.projectId,
  days: sinceIso ? Math.max(0, daysBetween(localDay(sinceIso), today)) : null,
});

export const blockedTasks = (open: TeamTask[], journal: Journal, today: string): StuckItem[] =>
  open
    .filter((t) => t.status === 'blocked')
    .map((t) => item(t, statusSince(t, 'blocked', journal), today))
    .sort(oldestFirst);

/** Terminées par leur auteur, pas encore validées (mig. 233). */
export const pendingValidations = (open: TeamTask[], journal: Journal, today: string): StuckItem[] =>
  open
    .filter((t) => t.status === 'review' && !!t.validatorId)
    .map((t) => item(t, statusSince(t, 'review', journal), today))
    .sort(oldestFirst);

/** Ouvertes, commencées, et non modifiées depuis `IDLE_DAYS` jours. */
export const idleTasks = (open: TeamTask[], today: string): StuckItem[] =>
  open
    .filter((t) => !t.startDate || t.startDate <= today)
    .map((t) => item(t, t.updatedAt, today))
    .filter((i) => i.days !== null && i.days >= IDLE_DAYS)
    .sort(oldestFirst);
