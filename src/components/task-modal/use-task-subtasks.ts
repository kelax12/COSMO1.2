// Sous-tâches d'une tâche qui existe : l'affichage change tout de suite,
// l'écriture part à chaque geste, hors du brouillon de la fiche.
import { useEffect, useRef, useState } from 'react';
import { useTask, useUpdateTask, type Subtask } from '@/modules/tasks';
import { usePromoteSubtask } from './use-promote-subtask';

/** @param taskId absent en création : rien n'est lu ni écrit. */
export function useTaskSubtasks(taskId: string | undefined, initialSubtasks?: Subtask[]) {
  // Le détail (getById) porte toujours subtasks ; le cache liste peut être
  // plus frais après une mutation : on privilégie le détail s'il existe.
  const { data: detail } = useTask(taskId ?? '');
  const { mutate } = useUpdateTask('subtasks');
  const promoteSubtask = usePromoteSubtask(taskId);
  /** Dernière checklist connue de la base : le point de départ de la fusion. */
  const stored = useRef<Subtask[]>(initialSubtasks ?? []);
  const [items, setItems] = useState<Subtask[]>(initialSubtasks ?? []);

  useEffect(() => {
    if (!taskId) return;
    stored.current = detail?.subtasks ?? initialSubtasks ?? [];
    setItems(stored.current);
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    `detail?.subtasks` et `initialSubtasks` omis : la resynchronisation n a
       lieu qu au changement de tache ou a l ARRIVEE du detail. Sur le CONTENU,
       elle ecraserait la frappe en cours dans la checklist. */
  }, [taskId, detail?.id]);

  const commit = (next: Subtask[]) => {
    setItems(next);
    if (!taskId) return;
    mutate({ id: taskId, updates: { subtasks: next }, baseSubtasks: stored.current }, {
      onSuccess: (task) => {
        stored.current = task.subtasks ?? [];
        // Ajouts d'un autre appareil : montrés, sauf si un geste a suivi.
        setItems((shown) => (shown === next ? stored.current : shown));
      },
    });
  };
  /** Convertir une sous-tâche en tâche. */
  const promote = (id: string) => promoteSubtask(id, items, (next) => { stored.current = next; setItems(next); });

  return { items, commit, promote };
}
