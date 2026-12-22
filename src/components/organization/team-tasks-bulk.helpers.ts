// Actions groupées de l'onglet Tâches : logique PURE, testée à part.

import type { TeamTask, UpdateTeamTaskInput } from '@/modules/team-projects';

export interface TaskBulkOutcome {
  done: TeamTask[];
  failed: TeamTask[];
}

/**
 * Lance `apply` sur chaque tâche que le geste CHANGE (`patchOf` non null), sans
 * s'arrêter au premier refus, et rend qui a réussi et qui a échoué : droits et
 * RLS se jugent tâche par tâche, il n'y a pas de transaction.
 */
export async function runTaskBulk<P>(
  tasks: readonly TeamTask[],
  patchOf: (task: TeamTask) => P | null,
  apply: (task: TeamTask, patch: P) => Promise<unknown>,
): Promise<TaskBulkOutcome> {
  const targets = tasks.flatMap((task) => {
    const patch = patchOf(task);
    return patch === null ? [] : [{ task, patch }];
  });
  const results = await Promise.allSettled(targets.map(async ({ task, patch }) => apply(task, patch)));
  return {
    done: targets.filter((_, i) => results[i].status === 'fulfilled').map((x) => x.task),
    failed: targets.filter((_, i) => results[i].status === 'rejected').map((x) => x.task),
  };
}

/** `''` retire l'échéance. Un début postérieur est ramené à l'échéance (CHECK mig. 153). */
export const deadlinePatch = (task: TeamTask, deadline: string): UpdateTeamTaskInput | null => {
  if ((task.deadline ?? '') === deadline) return null;
  return deadline && task.startDate && task.startDate > deadline ? { deadline, startDate: deadline } : { deadline };
};
