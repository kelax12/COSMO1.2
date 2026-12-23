// Ce qu'une suppression emporte et que l'écran n'a pas : la description (les
// listes sont allégées), les dépendances (cascade) et le lien des créneaux
// d'agenda (`ON DELETE SET NULL`). Lu juste avant la suppression, rendu par
// `useRestoreTask`.

import type { QueryClient } from '@tanstack/react-query';
import { getEventsRepository, getTasksRepository } from '@/lib/repository.factory';
import { withTimeout } from '@/lib/withTimeout';
import { eventsKeys } from '@/modules/events/constants';
import { taskKeys } from './constants';
import type { Task, TaskDependency } from './types';

interface DeletedTaskSnapshot {
  task: Task | null;
  dependencies: TaskDependency[];
  eventIds: string[];
}

const deletedKey = (id: string) => [...taskKeys.all, 'deleted', id] as const;

/** Au-delà, la suppression part sans attendre : « Annuler » rend alors ce que l'écran connaît. */
const CAPTURE_TIMEOUT_MS = 3_000;

const valueOf = <T,>(result: PromiseSettledResult<T>): T | null =>
  result.status === 'fulfilled' ? result.value : null;

export async function captureBeforeDelete(client: QueryClient, id: string): Promise<void> {
  const tasks = getTasksRepository();
  // Suppression groupée : le graphe et les liens ne sont lus qu'une fois.
  const [task, dependencies, events] = await Promise.allSettled([
    withTimeout(tasks.getById(id), CAPTURE_TIMEOUT_MS),
    withTimeout(client.fetchQuery({
      queryKey: taskKeys.dependencies(), queryFn: () => tasks.getDependencies(), staleTime: 5_000,
    }), CAPTURE_TIMEOUT_MS),
    withTimeout(client.fetchQuery({
      queryKey: eventsKeys.linkedToTasks(), queryFn: () => getEventsRepository().getLinkedToTasks(), staleTime: 5_000,
    }), CAPTURE_TIMEOUT_MS),
  ]);
  client.setQueryData<DeletedTaskSnapshot>(deletedKey(id), {
    task: valueOf(task),
    dependencies: (valueOf(dependencies) ?? []).filter((d) => d.taskId === id || d.dependsOnId === id),
    eventIds: (valueOf(events) ?? []).filter((e) => e.taskId === id).map((e) => e.id),
  });
}

export const readDeletedSnapshot = (client: QueryClient, id: string): DeletedTaskSnapshot | undefined =>
  client.getQueryData<DeletedTaskSnapshot>(deletedKey(id));

/**
 * Repose les liens une fois la tâche revenue. Un lien dont l'autre bout a
 * disparu est refusé par la base : il est laissé, la tâche reste restaurée.
 */
export async function relinkRestoredTask(id: string, snapshot: DeletedTaskSnapshot): Promise<void> {
  await Promise.allSettled([
    ...snapshot.dependencies.map((d) => getTasksRepository().addDependency(d.taskId, d.dependsOnId)),
    ...snapshot.eventIds.map((eventId) => getEventsRepository().update(eventId, { taskId: id })),
  ]);
}
