import { format } from 'date-fns';
import type { TeamProject } from '@/modules/team-projects';

/**
 * LA règle « projet à risque ». L'un des quatre suffit :
 * au moins 2 tâches en retard ; au moins 20 % des tâches ouvertes en retard à
 * partir de 5 ouvertes ; date de fin dépassée (projet non terminé) ; santé
 * déclarée à risque ou en difficulté.
 */
export function isProjectAtRisk(
  project: Pick<TeamProject, 'health' | 'dueDate' | 'status'>,
  counts: { open: number; overdue: number },
  now: Date = new Date(),
): boolean {
  const { open, overdue } = counts;
  return (
    overdue >= 2
    || (open >= 5 && overdue / open >= 0.2)
    || (project.status !== 'done' && !!project.dueDate && project.dueDate < format(now, 'yyyy-MM-dd'))
    || project.health === 'at_risk'
    || project.health === 'off_track'
  );
}
