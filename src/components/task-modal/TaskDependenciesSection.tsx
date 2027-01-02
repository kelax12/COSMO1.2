import { Suspense, useMemo, useState } from 'react';
import type { DependencyDirection } from '@/lib/dependency-graph';
import {
  useRemoveTaskDependency,
  useTaskDependencies,
  useTasksIncluding,
  type Task,
} from '@/modules/tasks';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import TaskDependenciesField from './TaskDependenciesField';

// Le sélecteur (~20 ko de source) ne s'ouvre qu'au clic sur « Ajouter une
// dépendance » : chargé à la demande, il sort du chunk `TaskModal`, qui avait
// franchi son plafond (29,3 ko > 29,0 ko). Même découpe que
// `TeamTaskMoreDetails` côté entreprise. Catalogue `tasks` déjà chargé par la
// modale.
const TaskDependencyPicker = lazyWithRetry(() => import('./TaskDependencyPicker'));

interface TaskDependenciesSectionProps {
  /**
   * Id de la tâche ouverte. On prend l'id et non l'objet parce que le corps
   * mobile ne dispose que de l'id — et parce que la tâche est de toute façon
   * relue dans la liste ici, donc la passer entière n'ajouterait qu'une
   * seconde source de vérité pour le même enregistrement.
   */
  taskId: string;
  /**
   * Lecture seule — une tâche partagée dont je ne suis pas propriétaire.
   * Le graphe personnel appartient à son propriétaire (mig. 132), donc en
   * pratique la section n'est même pas montée dans ce cas ; la prop existe
   * pour que l'appelant puisse afficher sans risquer un 403.
   */
  readOnly?: boolean;
}

/**
 * Dépendances d'une tâche personnelle (mig. 132) : ce qui la bloque, et ce
 * qu'elle bloque.
 *
 * Les deux sens sont affichés parce qu'ils répondent à deux questions
 * différentes : « puis-je commencer ? » (bloquée par) et « qu'est-ce que je
 * retarde si je glisse ? » (bloque). La seconde est celle qu'on oublie, et
 * c'est celle qui fait rater une échéance en aval.
 *
 * Le graphe n'est lu QUE depuis ce composant : c'est le seul endroit qui monte
 * `useTaskDependencies`. La page Tâches, ouverte bien plus souvent que le
 * modal, ne paie donc jamais cette requête.
 */
const TaskDependenciesSection = ({ taskId, readOnly = false }: TaskDependenciesSectionProps) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerDirection, setPickerDirection] = useState<DependencyDirection>('blockedBy');
  const openPicker = (direction: DependencyDirection) => { setPickerDirection(direction); setPickerOpen(true); };

  const { data: dependencies = [] } = useTaskDependencies();
  const removeDependency = useRemoveTaskDependency();

  // V14.1 (PER-01) : une arête peut viser une tâche terminée HORS du jeu de
  // travail (35 j) ; elle disparaissait alors de la liste sans que rien ne le
  // dise. La tâche ouverte elle-même peut venir de l'archive.
  const relatedIds = useMemo(
    () => [taskId, ...dependencies.flatMap((d) => (d.taskId === taskId ? [d.dependsOnId] : d.dependsOnId === taskId ? [d.taskId] : []))],
    [dependencies, taskId],
  );
  const allTasks = useTasksIncluding(relatedIds);

  const byId = useMemo(() => new Map(allTasks.map((x) => [x.id, x])), [allTasks]);
  const task = byId.get(taskId);
  // `useTasks` rend aussi les tâches qu'un ami m'a partagées : elles vivent
  // dans SON compte, et le trigger de la mig. 137 refuse une arête entre deux
  // comptes (`dependency_cross_account`). On ne propose donc que les tâches du
  // même propriétaire que la tâche ouverte.
  const sameAccountTasks = useMemo(
    () =>
      task
        ? allTasks.filter((x) =>
            x.userId && task.userId ? x.userId === task.userId : !x.sharedBy === !task.sharedBy,
          )
        : [],
    [allTasks, task],
  );
  // Une tâche partagée par un ami : son graphe appartient à son propriétaire.
  const locked = readOnly || !!task?.sharedBy;

  const blockedBy = useMemo(
    () =>
      dependencies
        .filter((d) => d.taskId === taskId)
        .map((d) => byId.get(d.dependsOnId))
        .filter((x): x is Task => !!x),
    [dependencies, taskId, byId],
  );

  const blocks = useMemo(
    () =>
      dependencies
        .filter((d) => d.dependsOnId === taskId)
        .map((d) => byId.get(d.taskId))
        .filter((x): x is Task => !!x),
    [dependencies, taskId, byId],
  );

  const remove = (item: Task, direction: DependencyDirection) =>
    removeDependency.mutate(
      direction === 'blockedBy'
        ? { taskId, dependsOnId: item.id }
        : { taskId: item.id, dependsOnId: taskId },
    );

  const picker = !locked && pickerOpen && task && (
    <Suspense fallback={null}>
      <TaskDependencyPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        task={task}
        tasks={sameAccountTasks}
        dependencies={dependencies}
        initialDirection={pickerDirection}
      />
    </Suspense>
  );

  return (
    <TaskDependenciesField blockedBy={blockedBy} blocks={blocks} locked={locked} onAdd={openPicker} onRemove={remove}>
      {picker}
    </TaskDependenciesField>
  );
};

export default TaskDependenciesSection;
