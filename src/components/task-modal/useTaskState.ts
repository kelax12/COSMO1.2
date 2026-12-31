import { effectiveStatus, useKnownTask, useUpdateTask, type TaskHealth, type TaskStatus } from '@/modules/tasks';
import { useMoveTask } from '@/components/task-board/use-move-task';

/**
 * Statut et santé courants d'une tâche perso, et leur écriture immédiate. Relue
 * dans les caches, pas prise dans les props : la fiche garde l'objet de son
 * ouverture, ce qui s'affiche doit suivre un déplacement fait ailleurs.
 */
export function useTaskState(taskId: string) {
  const task = useKnownTask(taskId);
  const move = useMoveTask();
  const { mutate: update } = useUpdateTask();
  if (!task) return null;
  const health = task.health ?? null;
  return {
    status: effectiveStatus(task),
    health,
    setStatus: (status: TaskStatus) => { move(task, status); },
    setHealth: (next: TaskHealth | null) => {
      if (next !== health) update({ id: task.id, updates: { health: next } });
    },
  };
}
