import { useMemo } from 'react';
import { useTeamTaskDependencies, useTeamTasks, type TeamTask } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';

interface Props {
  task: TeamTask;
  /** Ouvre la tâche attendue, par-dessus celle-ci. */
  onOpen: (task: TeamTask) => void;
}

/**
 * Ce que la tâche attend, en tête de la fiche.
 *
 * 🔴 Toujours visible, jamais dans « Plus de détails » : c'est l'information qui
 * change la décision de démarrer, elle ne doit pas se mériter.
 */
const TeamTaskBlockedNote = ({ task, onOpen }: Props) => {
  const { tp } = useT('org');
  const { data: allTasks = [] } = useTeamTasks(task.orgId);
  const { data: dependencies = [] } = useTeamTaskDependencies(task.orgId);

  const unfinished = useMemo(() => {
    const open = new Map(allTasks.filter((x) => !x.completed).map((x) => [x.id, x]));
    return dependencies
      .filter((d) => d.taskId === task.id)
      .map((d) => open.get(d.dependsOnId))
      .filter((x): x is TeamTask => !!x);
  }, [allTasks, dependencies, task.id]);

  if (unfinished.length === 0) return null;
  return (
    <div className="rounded-xl bg-orange-50 px-3 py-1 text-label text-orange-800 dark:bg-orange-500/10 dark:text-orange-300">
      <span className="mr-2">{tp('projects.blockedWarning', unfinished.length)}</span>
      {unfinished.map((x) => (
        <button key={x.id} type="button" onClick={() => onOpen(x)} className="mr-3 inline-flex min-h-11 items-center text-left font-semibold underline-offset-2 hover:underline md:min-h-8">
          {x.name}
        </button>
      ))}
    </div>
  );
};

export default TeamTaskBlockedNote;
