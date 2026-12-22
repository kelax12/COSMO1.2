// Ce qui fait qu'un projet demande de l'attention : ses faits et sa gravité.
// Règles pures, sans lecture ni écriture.

import { format } from 'date-fns';
import type { TeamProject, TeamProjectTaskStats, TeamTask } from '@/modules/team-projects';
import { isProjectAtRisk } from './project-risk.helpers';

export interface ProjectFacts {
  open: number;
  overdue: number;
  /** Prochaine échéance ouverte, aujourd'hui compris. `name` absent si la tâche est hors de l'extrait lu. */
  next: { date: string; name: string | null } | null;
}

/**
 * Les compteurs du serveur (mig. 191) priment sur les tâches lues, plafonnées.
 * Les noms ne viennent que des tâches.
 */
export function projectFacts(
  projectId: string,
  tasks: TeamTask[],
  stats: TeamProjectTaskStats | undefined,
  now: Date = new Date(),
): ProjectFacts {
  const today = format(now, 'yyyy-MM-dd');
  const mine = tasks.filter((t) => t.projectId === projectId);
  const openTasks = mine.filter((t) => !t.completed);
  const upcoming = openTasks
    .filter((t): t is TeamTask & { deadline: string } => !!t.deadline && t.deadline >= today)
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  const nextDate = stats ? stats.nextDeadline : upcoming?.deadline ?? null;
  return {
    open: stats ? stats.total - stats.completed : openTasks.length,
    overdue: stats ? stats.overdue : openTasks.filter((t) => !!t.deadline && t.deadline < today).length,
    next: nextDate
      ? { date: nextDate, name: openTasks.find((t) => t.deadline === nextDate)?.name ?? null }
      : null,
  };
}

const HEALTH_RANK = { off_track: 0, at_risk: 1, on_track: 3 } as const;

/**
 * Tri par gravité, du plus grave au moins grave :
 * 1. les projets terminés passent en dernier ;
 * 2. les projets à risque (`isProjectAtRisk`) d'abord ;
 * 3. puis la santé déclarée (en difficulté, à risque, non déclarée, dans les temps) ;
 * 4. puis la date de fin dépassée, le nombre de retards, la date de fin la plus proche.
 */
export function compareBySeverity(
  a: TeamProject,
  b: TeamProject,
  counts: (p: TeamProject) => { open: number; overdue: number },
  now: Date = new Date(),
): number {
  const today = format(now, 'yyyy-MM-dd');
  const key = (p: TeamProject) => {
    const c = counts(p);
    const done = p.status === 'done';
    return [
      done ? 1 : 0,
      !done && isProjectAtRisk(p, c, now) ? 0 : 1,
      p.health ? HEALTH_RANK[p.health] : 2,
      !done && !!p.dueDate && p.dueDate < today ? 0 : 1,
      -c.overdue,
    ];
  };
  const ka = key(a);
  const kb = key(b);
  for (let i = 0; i < ka.length; i += 1) {
    if (ka[i] !== kb[i]) return ka[i] - kb[i];
  }
  return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
}
