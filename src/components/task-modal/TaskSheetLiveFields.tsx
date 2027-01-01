// Sous-tâches, statut et santé d'une tâche qui existe, au format de la fiche :
// enregistrés à chaque geste, comme en entreprise.
import { effectiveStatus, useKnownTask, useUpdateTask, type Task } from '@/modules/tasks';
import { useMoveTask } from '@/components/task-board/use-move-task';
import { DraftSubtasks } from './CreateTaskDraftFields';
import CreateTaskStateRows from './CreateTaskStateRows';
import { useIsBlocked } from './use-is-blocked';
import { useTaskSubtasks } from './use-task-subtasks';

export const LiveSubtasks = ({ task }: { task: Task }) => {
  const { items, commit, promote } = useTaskSubtasks(task.id, task.subtasks);
  return <DraftSubtasks value={items} onChange={commit} checkable onPromote={promote} />;
};

export const LiveStateRows = ({ task: opened, openRow, setOpenRow }: {
  task: Task;
  openRow: string | null;
  setOpenRow: (v: string | null) => void;
}) => {
  // Relue dans le cache : le Tableau a pu la déplacer depuis l'ouverture.
  const task = useKnownTask(opened.id) ?? opened;
  const blocked = useIsBlocked(task.id);
  const move = useMoveTask();
  const { mutate: update } = useUpdateTask();
  const health = task.health ?? null;
  return (
    <CreateTaskStateRows
      status={effectiveStatus(task)}
      health={health}
      blocked={blocked}
      onStatus={(s) => move(task, s)}
      onHealth={(h) => { if (h !== health) update({ id: task.id, updates: { health: h } }); }}
      openRow={openRow}
      setOpenRow={setOpenRow}
    />
  );
};
