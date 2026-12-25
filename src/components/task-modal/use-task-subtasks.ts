// Sous-tâches d'une tâche qui existe : l'affichage change tout de suite,
// l'écriture part à chaque geste, hors du brouillon de la fiche.
import { useEffect, useState } from 'react';
import { useTask, useUpdateTask, type Subtask } from '@/modules/tasks';
import { usePromoteSubtask } from './use-promote-subtask';

/** @param taskId absent en création : rien n'est lu ni écrit. */
export function useTaskSubtasks(taskId: string | undefined, initialSubtasks?: Subtask[]) {
  // Le détail (getById) porte toujours subtasks ; le cache liste peut être
  // plus frais après une mutation : on privilégie le détail s'il existe.
  const { data: detail } = useTask(taskId ?? '');
  const { mutate } = useUpdateTask('subtasks');
  const promoteSubtask = usePromoteSubtask(taskId);
  const [items, setItems] = useState<Subtask[]>(initialSubtasks ?? []);

  useEffect(() => {
    if (!taskId) return;
    setItems(detail?.subtasks ?? initialSubtasks ?? []);
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    `detail?.subtasks` et `initialSubtasks` omis : la resynchronisation n a
       lieu qu au changement de tache ou a l ARRIVEE du detail. Sur le CONTENU,
       elle ecraserait la frappe en cours dans la checklist. */
  }, [taskId, detail?.id]);

  const commit = (next: Subtask[]) => {
    setItems(next);
    if (taskId) mutate({ id: taskId, updates: { subtasks: next } });
  };
  /** Convertir une sous-tâche en tâche. */
  const promote = (id: string) => promoteSubtask(id, items, setItems);

  return { items, commit, promote };
}
