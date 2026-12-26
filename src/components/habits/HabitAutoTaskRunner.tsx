// Crée, chaque jour prévu, la tâche des habitudes qui le demandent (mig. 265).
// Headless, monté une fois dans `Layout`. La réservation du jour (`claimDay`)
// passe AVANT la création : deux onglets ou deux appareils n'en créent qu'une.
// Une création ratée est reprise plus tard (`auto-task-pending.ts`).
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useHabits, useHabitAutoTasks, dueAutoTasks, autoTaskInput, habitAutoTaskKeys,
} from '@/modules/habits';
import { getHabitAutoTaskRepository } from '@/modules/habits/auto-task.instance';
import { clearPending, markPending, pendingToRetry } from '@/modules/habits/auto-task-pending';
import { useCreateTaskOnce } from '@/modules/tasks';

const HabitAutoTaskRunner: React.FC = () => {
  const { data: habits } = useHabits();
  const { data: settings } = useHabitAutoTasks();
  const { mutateAsync: createOnce } = useCreateTaskOnce();
  const queryClient = useQueryClient();
  const running = useRef(false);

  useEffect(() => {
    if (!habits || !settings || settings.length === 0 || running.current) return;
    // Même convention de jour que les coches d'habitude (date machine).
    const day = new Date().toLocaleDateString('en-CA');
    const due = dueAutoTasks(habits, settings, day);
    const retries = pendingToRetry(day).flatMap((pending) => {
      const habit = habits.find((h) => h.id === pending.habitId);
      const setting = settings.find((s) => s.habitId === pending.habitId);
      return habit && setting ? [{ habit, setting, taskId: pending.taskId }] : [];
    });
    if (due.length === 0 && retries.length === 0) return;
    running.current = true;
    void (async () => {
      const repo = getHabitAutoTaskRepository();
      const create = async ({ habit, setting }: (typeof due)[number], taskId: string, retry: boolean) => {
        markPending(habit.id, day, taskId);
        await createOnce({ id: taskId, input: autoTaskInput(habit, setting, day), retry });
        clearPending(taskId);
      };
      for (const { taskId, ...item } of retries) {
        await create(item, taskId, true).catch(() => { /* toast du hook ; reprise au passage suivant */ });
      }
      for (const { habit, setting } of due) {
        try {
          if (await repo.claimDay(habit.id, day)) {
            await create({ habit, setting }, crypto.randomUUID(), false);
          }
        } catch {
          // L'erreur de création remonte déjà par le toast du hook, et la tâche
          // sera reprise ; on passe à l'habitude suivante.
        }
      }
      await queryClient.invalidateQueries({ queryKey: habitAutoTaskKeys.list() });
      running.current = false;
    })();
  }, [habits, settings, createOnce, queryClient]);

  return null;
};

export default HabitAutoTaskRunner;
