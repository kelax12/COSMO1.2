// ═══════════════════════════════════════════════════════════════════
// Sélection multiple + actions groupées de l'onglet Projets
// ═══════════════════════════════════════════════════════════════════
//
// Extrait de `TeamProjectsTab` : un bloc autonome (un mode, un ensemble d'ids,
// des actions de lot) qui n'a besoin de rien du reste de l'onglet sinon la
// liste visible et les mutations. Le sortir garde l'onglet lisible et rend ce
// comportement testable sans monter tout l'écran.
//
//, la sélection vaut pour TOUTES les vues (liste, tableau,
// planning) et le lot sait réassigner, déplacer et changer de statut, chaque
// geste avec son « Annuler » : c'est le même filet que la suppression.

import { useMemo, useState } from 'react';
import { showUndoToast } from '@/lib/undo-toast';
import { useT } from '@/i18n/useT';
import type { TeamTask, TeamTaskStatus, UpdateTeamTaskInput } from '@/modules/team-projects';

interface Options {
  /** Tâches actuellement affichées — une sélection ne survit pas au filtre. */
  visibleTasks: TeamTask[];
  setCompleted: (task: TeamTask, completed: boolean) => void;
  deleteTask: (taskId: string) => Promise<unknown>;
  /** Recrée une tâche supprimée (annulation du lot). */
  restoreTask: (task: TeamTask) => void;
  /** Libellé de l'annulation groupée, déjà pluralisé par l'appelant. */
  deletedLabel: (count: number) => string;
  /** Patch d'une tâche — réassigner, déplacer, changer de statut. */
  updateTask?: (task: TeamTask, input: UpdateTeamTaskInput) => Promise<unknown>;
  /** Libellés d'annulation des trois gestes de lot, déjà pluralisés. */
  labels?: {
    reassigned: (count: number) => string;
    moved: (count: number) => string;
    statusChanged: (count: number) => string;
  };
  /**
   * Portée d'assignation (mig. 115) : un ajout hors portée est ignoré plutôt
   * que d'échouer tâche par tâche sur la RLS.
   */
  canAssign?: (userId: string) => boolean;
}

/**
 * Nouvelle liste d'assignés d'une tâche pour un geste de lot. `null` retire
 * tout le monde ; sinon on AJOUTE la personne (une réassignation de lot ne
 * doit pas retirer silencieusement les co-assignés d'une tâche partagée).
 */
export const nextAssignees = (current: string[], userId: string | null): string[] =>
  userId === null ? [] : current.includes(userId) ? current : [...current, userId];

/**
 * Assignés à écrire quand on enregistre un choix fait sur `opened` : les ajouts
 * et retraits de la personne, appliqués à la tâche du moment. Écrire la liste
 * du formulaire effaçait un collègue assigné entre-temps.
 */
export const mergeAssignees = (opened: string[], chosen: string[], current: string[]): string[] => [
  ...current.filter((id) => chosen.includes(id) || !opened.includes(id)),
  ...chosen.filter((id) => !opened.includes(id) && !current.includes(id)),
];

/**
 * Statut d'avant, à réécrire par « Annuler ». `completed` seul ramenait une
 * tâche « en revue » à « à faire » (trigger mig. 091), et `status` seul perdait
 * le statut propre au projet (mig. 197).
 */
export const statusBefore = (task: TeamTask): UpdateTeamTaskInput =>
  ({ status: task.status, customStatusId: task.customStatusId ?? null });

/** Projet d'avant : changer de projet détache le statut propre (mig. 197). */
export const projectBefore = (task: TeamTask): UpdateTeamTaskInput =>
  ({ projectId: task.projectId, customStatusId: task.customStatusId ?? null });

/** Les tâches que le serveur a acceptées ; chaque refus est déjà dit par son toast. */
const acceptedOf = async (tasks: TeamTask[], run: (task: TeamTask) => Promise<unknown>): Promise<TeamTask[]> => {
  const results = await Promise.allSettled(tasks.map(run));
  return tasks.filter((_, i) => results[i].status === 'fulfilled');
};

export const useTeamTasksSelection = ({
  visibleTasks, setCompleted, deleteTask, restoreTask, deletedLabel, updateTask, labels, canAssign,
}: Options) => {
  const { tp: tpa } = useT('orgAdmin');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const toggleSelect = (task: TeamTask) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(task.id)) next.delete(task.id);
      else next.add(task.id);
      return next;
    });

  const clearSelection = () => setSelectedIds(new Set());

  const exitSelectMode = () => {
    setSelectMode(false);
    clearSelection();
  };

  /** Tâches sélectionnées ENCORE visibles — une sélection ne survit pas au filtre. */
  const selectedTasks = useMemo(
    () => visibleTasks.filter((t) => selectedIds.has(t.id)),
    [visibleTasks, selectedIds],
  );

  const bulkSetCompleted = (completed: boolean) => {
    for (const task of selectedTasks) {
      if (task.completed === completed) continue;
      setCompleted(task, completed);
    }
    clearSelection();
  };

  // Suppression groupée : une seule ligne d'annulation qui recrée TOUT le lot,
  // plutôt qu'un toast par tâche qui noierait l'écran.
  const bulkDelete = async () => {
    const chosen = [...selectedTasks];
    clearSelection();
    const doomed = await acceptedOf(chosen, (task) => deleteTask(task.id));
    if (doomed.length === 0) return;
    showUndoToast(deletedLabel(doomed.length), () => {
      for (const task of doomed) restoreTask(task);
    });
  };

  /**
   * Applique un patch à chaque tâche du lot qui CHANGE réellement, puis
   * propose d'annuler en réécrivant l'état d'avant, tâche par tâche.
   */
  const applyWithUndo = async (
    patchOf: (task: TeamTask) => UpdateTeamTaskInput | null,
    undoOf: (task: TeamTask) => UpdateTeamTaskInput,
    label: ((count: number) => string) | undefined,
  ) => {
    if (!updateTask) return;
    const toChange = selectedTasks.filter((task) => patchOf(task) !== null);
    clearSelection();
    const changed = await acceptedOf(toChange, (task) => updateTask(task, patchOf(task)!));
    if (changed.length > 0 && label) {
      showUndoToast(label(changed.length), () => {
        void acceptedOf(changed, (task) => updateTask(task, undoOf(task)));
      });
    }
  };

  const bulkAssign = async (userId: string | null) => {
    if (userId !== null && canAssign && !canAssign(userId)) return;
    await applyWithUndo(
      (task) => {
        const next = nextAssignees(task.assigneeIds, userId);
        return next.length === task.assigneeIds.length && next.every((id) => task.assigneeIds.includes(id))
          ? null
          : { assigneeIds: next };
      },
      (task) => ({ assigneeIds: task.assigneeIds }),
      labels?.reassigned,
    );
  };

  const bulkMove = (projectId: string) =>
    applyWithUndo(
      (task) => (task.projectId === projectId ? null : { projectId }),
      projectBefore,
      labels?.moved,
    );

  // `status` seul : le serveur synchronise `completed` (trigger mig. 091).
  const bulkSetStatus = (status: TeamTaskStatus) =>
    applyWithUndo(
      (task) => (task.status === status ? null : { status }),
      statusBefore,
      labels?.statusChanged,
    );

  // Priorité et échéance en lot (audit : « trois actions
  // seulement »). Même filet que les autres gestes : un « Annuler » qui réécrit
  // la valeur d'avant, tâche par tâche.
  const bulkSetPriority = (priority: number) =>
    applyWithUndo(
      (task) => (task.priority === priority ? null : { priority }),
      (task) => ({ priority: task.priority }),
      (count) => tpa('bulk.priorityChanged', count),
    );

  /** `''` retire l'échéance. Une date de début postérieure est ramenée à l'échéance (CHECK mig. 153). */
  const bulkSetDeadline = (deadline: string) =>
    applyWithUndo(
      (task) => {
        if ((task.deadline ?? '') === deadline) return null;
        const clampStart = !!deadline && !!task.startDate && task.startDate > deadline;
        return clampStart ? { deadline, startDate: deadline } : { deadline };
      },
      (task) => ({ deadline: task.deadline ?? '', startDate: task.startDate ?? '' }),
      (count) => tpa('bulk.deadlineChanged', count),
    );

  /** Tout ce que `BulkActionsBar` consomme, d'un seul tenant. */
  const bulkBarProps = {
    count: selectedTasks.length,
    // Visibles seulement : `selectedIds` garde celles qu'un filtre a masquées.
    selectedTaskIds: selectedTasks.map((t) => t.id),
    hasOpen: selectedTasks.some((t) => !t.completed),
    hasCompleted: selectedTasks.some((t) => t.completed),
    onComplete: () => bulkSetCompleted(true),
    onReopen: () => bulkSetCompleted(false),
    onDelete: bulkDelete,
    onExit: exitSelectMode,
    onAssign: bulkAssign,
    onMove: bulkMove,
    onSetStatus: bulkSetStatus,
    onSetPriority: bulkSetPriority,
    onSetDeadline: bulkSetDeadline,
  };

  return {
    bulkBarProps,
    bulkSetPriority,
    bulkSetDeadline,
    selectMode,
    setSelectMode,
    selectedIds,
    selectedTasks,
    toggleSelect,
    clearSelection,
    exitSelectMode,
    bulkSetCompleted,
    bulkDelete,
    bulkAssign,
    bulkMove,
    bulkSetStatus,
  };
};
