import { useMemo } from 'react';
import { useTaskDependencies, useTasksIncluding } from '@/modules/tasks';

/** Une tâche dont elle dépend n'est pas terminée : elle est bloquée. */
export function useIsBlocked(taskId: string): boolean {
  const { data: dependencies = [] } = useTaskDependencies();
  const blockerIds = useMemo(
    () => dependencies.filter((d) => d.taskId === taskId).map((d) => d.dependsOnId),
    [dependencies, taskId],
  );
  const tasks = useTasksIncluding(blockerIds);
  return tasks.some((task) => !task.completed && blockerIds.includes(task.id));
}
