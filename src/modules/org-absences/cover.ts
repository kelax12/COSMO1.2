// ORG-ABSENCES : ce qu'une absence laisse à couvrir, et les jours. Fonctions pures.
// Tout se calcule sur des clés de jour, jamais en ajoutant 24 heures (changement d'heure).
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { deadlineDayKey } from '@/lib/deadline';
import { addDaysToKey, daysBetweenKeys, weekdayOfKey } from '@/lib/timezone';
import type { CoverItem, OrgAbsence } from './types';

/** Borne de la base (`org_absences_period`). */
export const ABSENCE_MAX_DAYS = 366;

export interface Period {
  startDay: string;
  endDay: string;
}

const inside = (day: string, p: Period): boolean => day >= p.startDay && day <= p.endDay;

export const isValidPeriod = (p: Period): boolean =>
  !!p.startDay && !!p.endDay && p.endDay >= p.startDay && daysBetweenKeys(p.startDay, p.endDay) <= ABSENCE_MAX_DAYS;

export const overlaps = (a: Period, b: Period): boolean => a.startDay <= b.endDay && b.startDay <= a.endDay;

/** L'absence de cette personne qui couvre ce jour. */
export const absenceOn = (absences: OrgAbsence[], userId: string, day: string): OrgAbsence | undefined =>
  absences.find((a) => a.userId === userId && inside(day, a));

/** Son absence en cours, sinon la prochaine. */
export const nextAbsence = (absences: OrgAbsence[], userId: string, today: string): OrgAbsence | undefined =>
  absences
    .filter((a) => a.userId === userId && a.endDay >= today)
    .sort((a, b) => a.startDay.localeCompare(b.startDay))[0];

/** Premier jour ouvré après le retour (`workDays` : 0 = dimanche, comme `org_settings`). */
export function firstWorkDayAfter(endDay: string, workDays: number[]): string {
  for (let i = 1; i <= 7; i += 1) {
    const day = addDaysToKey(endDay, i);
    if (workDays.includes(weekdayOfKey(day))) return day;
  }
  return addDaysToKey(endDay, 1);
}

/** Une tâche à couvrir est due pendant l'absence, ou déjà en retard. */
export const taskNeedsCover = (day: string, period: Period, today: string): boolean =>
  !!day && (day < today || inside(day, period));

/** Un projet à couvrir finit pendant l'absence. */
export const projectNeedsCover = (day: string, period: Period): boolean => !!day && inside(day, period);

interface CoverInput extends Period {
  userId: string;
  tasks: TeamTask[];
  projects: TeamProject[];
  today: string;
  /** Anciennes dates d'une absence modifiée : seuls les NOUVEAUX éléments sortent. */
  previous?: Period | null;
}

/**
 * Tâches non terminées à échéance dans la période, tâches en retard, et projets
 * dont la personne est responsable qui finissent dans la période.
 */
export function coverItems({ userId, tasks, projects, today, previous, startDay, endDay }: CoverInput): CoverItem[] {
  const period = { startDay, endDay };
  const active = new Set(projects.filter((p) => !p.archivedAt && !p.isTemplate).map((p) => p.id));
  const out: CoverItem[] = [];

  for (const t of tasks) {
    const day = deadlineDayKey(t.deadline);
    if (t.completed || !active.has(t.projectId) || !t.assigneeIds.includes(userId)) continue;
    const overdue = day < today;
    if (!taskNeedsCover(day, period, today)) continue;
    if (previous && (overdue || inside(day, previous))) continue;
    out.push({
      key: `task:${t.id}`, kind: 'task', id: t.id, name: t.name, projectId: t.projectId, day, overdue,
      others: t.assigneeIds.filter((id) => id !== userId),
    });
  }
  for (const p of projects) {
    const day = p.dueDate ?? '';
    if (p.ownerId !== userId || !active.has(p.id) || p.status === 'done' || !projectNeedsCover(day, period)) continue;
    if (previous && inside(day, previous)) continue;
    out.push({
      key: `project:${p.id}`, kind: 'project', id: p.id, name: p.name, projectId: p.id, day,
      overdue: day < today, others: [],
    });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
}
