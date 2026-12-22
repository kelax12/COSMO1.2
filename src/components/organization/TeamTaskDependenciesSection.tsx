import { useMemo, useState } from 'react';
import {
  useTeamTaskDependencies,
  useRemoveTaskDependency,
  useTeamTasks,
  type TeamTask,
} from '@/modules/team-projects';
import TeamTaskDependencyPicker from './TeamTaskDependencyPicker';
import TeamTaskDependencyColumns from './TeamTaskDependencyColumns';
import type { DependencyDirection } from '@/lib/dependency-graph';

interface TeamTaskDependenciesSectionProps {
  task: TeamTask;
  /** Droit `task.editAny` pour modifier le graphe ; tout le monde le lit. */
  canEditDependencies: boolean;
}

/**
 * Dépendances d'une tâche d'équipe (mig. 108) : ce qui la bloque, et ce
 * qu'elle bloque.
 *
 * Les deux sens sont affichés parce qu'ils répondent à deux questions
 * différentes : « puis-je commencer ? » (bloquée par) et « qui est-ce que je
 * retarde si je glisse ? » (bloque). La seconde est celle qu'on oublie, et
 * c'est celle qui coûte cher en réunion.
 */
const TeamTaskDependenciesSection = ({ task, canEditDependencies }: TeamTaskDependenciesSectionProps) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerDirection, setPickerDirection] = useState<DependencyDirection>('blockedBy');

  const { data: allTasks = [] } = useTeamTasks(task.orgId);
  const { data: dependencies = [] } = useTeamTaskDependencies(task.orgId);
  const removeDependency = useRemoveTaskDependency(task.orgId);

  const byId = useMemo(() => new Map(allTasks.map((x) => [x.id, x])), [allTasks]);

  const blockedBy = useMemo(
    () =>
      dependencies
        .filter((d) => d.taskId === task.id)
        .map((d) => byId.get(d.dependsOnId))
        .filter((x): x is TeamTask => !!x),
    [dependencies, task.id, byId],
  );

  const blocks = useMemo(
    () =>
      dependencies
        .filter((d) => d.dependsOnId === task.id)
        .map((d) => byId.get(d.taskId))
        .filter((x): x is TeamTask => !!x),
    [dependencies, task.id, byId],
  );

  return (
    <>
      <TeamTaskDependencyColumns
        blockedBy={blockedBy}
        blocks={blocks}
        canEdit={canEditDependencies}
        onAdd={(direction) => { setPickerDirection(direction); setPickerOpen(true); }}
        onRemove={(item, direction) =>
          removeDependency.mutate(
            direction === 'blockedBy'
              ? { taskId: task.id, dependsOnId: item.id }
              : { taskId: item.id, dependsOnId: task.id },
          )}
      />

      {canEditDependencies && pickerOpen && (
        <TeamTaskDependencyPicker
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          task={task}
          tasks={allTasks}
          dependencies={dependencies}
          initialDirection={pickerDirection}
        />
      )}
    </>
  );
};

export default TeamTaskDependenciesSection;
