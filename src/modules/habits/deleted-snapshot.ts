// Ce qu'une suppression d'habitude emporte et que l'écran n'a pas : les jours
// cochés au-delà de la fenêtre lue (`get_my_habits` est borné) et l'option de
// tâche automatique (cascade). Lu juste avant, rendu par `useRestoreHabit`.

import type { QueryClient } from '@tanstack/react-query';
import { getHabitsRepository } from '@/lib/repository.factory';
import { withTimeout } from '@/lib/withTimeout';
import { getHabitAutoTaskRepository } from './auto-task.instance';
import type { HabitAutoTask } from './auto-task.repository';
import { habitKeys } from './constants';
import type { Habit } from './types';

interface DeletedHabitSnapshot {
  completions?: Habit['completions'];
  autoTask?: HabitAutoTask;
}

const deletedKey = (id: string) => [...habitKeys.all, 'deleted', id] as const;

/** Au-delà, la suppression part sans attendre. */
const CAPTURE_TIMEOUT_MS = 3_000;

const isTruncated = (habit: Habit): boolean =>
  (habit.completionsTotal ?? 0) > Object.values(habit.completions).filter(Boolean).length;

export async function captureHabitBeforeDelete(client: QueryClient, habit: Habit): Promise<void> {
  const [all, options] = await Promise.allSettled([
    isTruncated(habit) ? withTimeout(getHabitsRepository().fetchAllForExport(), CAPTURE_TIMEOUT_MS) : Promise.resolve([]),
    withTimeout(Promise.resolve(getHabitAutoTaskRepository().list()), CAPTURE_TIMEOUT_MS),
  ]);
  client.setQueryData<DeletedHabitSnapshot>(deletedKey(habit.id), {
    completions: all.status === 'fulfilled' ? all.value.find((h) => h.id === habit.id)?.completions : undefined,
    autoTask: options.status === 'fulfilled' ? options.value.find((o) => o.habitId === habit.id) : undefined,
  });
}

export const readDeletedHabit = (client: QueryClient, id: string): DeletedHabitSnapshot | undefined =>
  client.getQueryData<DeletedHabitSnapshot>(deletedKey(id));

/** L'option revient avec son dernier jour réservé : la tâche du jour déjà créée ne se double pas. */
export async function restoreAutoTask({ habitId, category, lastDay }: HabitAutoTask): Promise<void> {
  const repository = getHabitAutoTaskRepository();
  await repository.enable(habitId, category);
  if (lastDay) await repository.claimDay(habitId, lastDay);
}
