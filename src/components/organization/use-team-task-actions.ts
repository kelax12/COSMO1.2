// ═══════════════════════════════════════════════════════════════════
// La barre basse de l'onglet Tâches branchée sur les mutations
//
// Les mutations de la ligne, en mode `silent` (un toast par tâche noierait
// l'écran), attendues une à une : UN compte rendu dit combien ont été modifiées
// et combien ne l'ont pas été. Les refusées restent cochées, pour réessayer.
// ═══════════════════════════════════════════════════════════════════

import { useState } from 'react';
import { toast } from '@/lib/toast';
import { showUndoToast } from '@/lib/undo-toast';
import {
  assigneeChange, useUpdateTeamTask, useDeleteTeamTask, useRestoreTeamTask,
  type TeamTask, type TeamTaskStatus, type UpdateTeamTaskInput,
} from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import { nextAssignees, projectBefore, statusBefore } from './use-team-tasks-selection';
import type { TeamTasksBulk } from './use-team-tasks-bulk';
import { runTaskBulk, deadlinePatch, type TaskBulkOutcome } from './team-tasks-bulk.helpers';

export const useTeamTaskActions = (orgId: string, bulk: TeamTasksBulk) => {
  const { t, tp } = useT('portfolio');
  const updateTask = useUpdateTeamTask(orgId, { silent: true });
  const deleteTask = useDeleteTeamTask(orgId, { silent: true });
  const restoreTask = useRestoreTeamTask(orgId);
  const [pending, setPending] = useState(false);
  /** Compte rendu d'un geste partiel, affiché dans la barre tant qu'elle reste. */
  const [report, setReport] = useState<string | null>(null);

  const update = (task: TeamTask, input: UpdateTeamTaskInput) => updateTask.mutateAsync({ taskId: task.id, input });

  /** Recoche les refusées, et elles seules. */
  const keepFailed = (failed: TeamTask[]) => {
    bulk.clearSelection();
    failed.forEach(bulk.toggleSelect);
    if (failed.length === 0) bulk.exitSelectMode();
  };

  const announce = (
    { done, failed }: TaskBulkOutcome,
    keys: { ok: 'lot7Tasks.modified' | 'lot7Tasks.deleted'; ko: 'lot7Tasks.notModified' | 'lot7Tasks.notDeleted' },
    undo: (task: TeamTask) => Promise<unknown>,
  ) => {
    const message = [
      done.length > 0 ? tp(keys.ok, done.length) : null,
      failed.length > 0 ? tp(keys.ko, failed.length) : null,
    ].filter(Boolean).join(', ');
    setReport(failed.length > 0 ? message : null);
    if (done.length === 0) {
      if (failed.length > 0) toast.error(message);
      else toast(t('lot7Tasks.nothingToChange'));
      return;
    }
    showUndoToast(message, () => {
      void runTaskBulk(done, (task) => task, undo).then((back) => {
        if (back.failed.length > 0) toast.error(tp('lot7Tasks.notRestored', back.failed.length));
      });
    });
  };

  const patch = async (
    patchOf: (task: TeamTask) => UpdateTeamTaskInput | null,
    undoOf: (task: TeamTask) => UpdateTeamTaskInput,
  ) => {
    setPending(true);
    try {
      const outcome = await runTaskBulk(bulk.selectedTasks, patchOf, update);
      keepFailed(outcome.failed);
      // `task` est l'instantané d'AVANT le geste : c'est lui que l'annulation réécrit.
      announce(outcome, { ok: 'lot7Tasks.modified', ko: 'lot7Tasks.notModified' }, (task) => update(task, undoOf(task)));
    } finally {
      setPending(false);
    }
  };

  return {
    pending,
    report,
    clearReport: () => setReport(null),
    setDeadline: (deadline: string) =>
      patch((task) => deadlinePatch(task, deadline), (task) => ({ deadline: task.deadline ?? '', startDate: task.startDate ?? '' })),
    /** Ajoute la personne ; `null` retire tout le monde. */
    assign: (userId: string | null) => {
      if (userId !== null && !bulk.canAssign(userId)) return Promise.resolve();
      return patch(
        (task) => {
          const next = nextAssignees(task.assigneeIds, userId);
          return next.length === task.assigneeIds.length ? null : { assignees: assigneeChange(task.assigneeIds, next) };
        },
        (task) => ({ assignees: assigneeChange(nextAssignees(task.assigneeIds, userId), task.assigneeIds) }),
      );
    },
    setStatus: (status: TeamTaskStatus) =>
      patch((task) => (task.status === status ? null : { status }), statusBefore),
    setCompleted: (completed: boolean) =>
      patch((task) => (task.completed === completed ? null : { completed }), statusBefore),
    setPriority: (priority: number) =>
      patch((task) => (task.priority === priority ? null : { priority }), (task) => ({ priority: task.priority })),
    move: (projectId: string) =>
      patch((task) => (task.projectId === projectId ? null : { projectId }), projectBefore),
    remove: async () => {
      setPending(true);
      try {
        const outcome = await runTaskBulk(bulk.selectedTasks, (task) => task.id, (_, id) => deleteTask.mutateAsync(id));
        keepFailed(outcome.failed);
        announce(outcome, { ok: 'lot7Tasks.deleted', ko: 'lot7Tasks.notDeleted' }, (task) => restoreTask.mutateAsync(task.id));
      } finally {
        setPending(false);
      }
    },
  };
};
