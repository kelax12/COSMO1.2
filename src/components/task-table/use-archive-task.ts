import { useCallback } from 'react';
import { useUpdateTask, type Task } from '@/modules/tasks';
import { showUndoToast } from '@/lib/undo-toast';
import { useT } from '@/i18n/useT';

/** Archive une tâche, ou la désarchive si elle l'est ; « Annuler » défait le geste. */
export function useArchiveTask() {
  const { t } = useT('tasks');
  const { mutate, mutateAsync } = useUpdateTask();
  return useCallback(async (task: Task) => {
    const before = task.archivedAt ?? null;
    const archivedAt = before ? null : new Date().toISOString();
    // Pas de rappel `onSuccess` sur `mutate` : la ligne se démonte, il ne partirait pas.
    const ok = await mutateAsync({ id: task.id, updates: { archivedAt } }).then(() => true, () => false);
    if (ok) showUndoToast(t(archivedAt ? 'toast.archived' : 'toast.unarchived'), () => mutate({ id: task.id, updates: { archivedAt: before } }));
  }, [mutate, mutateAsync, t]);
}
