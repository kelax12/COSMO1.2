import { createContext } from 'react';
import type { Task } from '@/modules/tasks';
import { daysUntilDeadline } from '@/lib/deadline';

/** Rang d'une tâche : la plus en retard d'abord, puis le jour le plus proche, sans date en dernier. */
const dayRank = (task: Task) => {
  const days = task.deadline ? daysUntilDeadline(task.deadline) : Number.POSITIVE_INFINITY;
  return Number.isFinite(days) ? days : Number.MAX_SAFE_INTEGER;
};
/** 1 = très haute ; sans priorité (0), après toutes les autres. */
const priorityRank = (task: Task) => task.priority || 9;

/** La tâche à faire d'abord, affichée en grand en tête de la page Tâches (maquette 393). */
export function pickFocusTask(tasks: Task[]): Task | null {
  let best: Task | null = null;
  for (const task of tasks) {
    if (task.completed) continue;
    if (!best) { best = task; continue; }
    const gap = dayRank(task) - dayRank(best) || priorityRank(task) - priorityRank(best);
    if (gap < 0) best = task;
  }
  return best;
}

/** Identifiant de cette tâche : la liste mobile ne la répète pas juste en dessous. */
export const FocusTaskContext = createContext<string | null>(null);
