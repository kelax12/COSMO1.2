import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { filterByStatus } from './team-projects.helpers';

/**
 * Tâches en retard par personne, comptées comme l'onglet Tâches les liste :
 * projets actifs seulement, et le même filtre « En retard ».
 */
export function overdueByAssignee(tasks: TeamTask[], projects: TeamProject[]): Map<string, number> {
  const active = new Set(projects.filter((p) => !p.archivedAt).map((p) => p.id));
  const out = new Map<string, number>();
  for (const task of filterByStatus(tasks.filter((t) => active.has(t.projectId)), 'overdue')) {
    for (const userId of task.assigneeIds) out.set(userId, (out.get(userId) ?? 0) + 1);
  }
  return out;
}
