// Le brouillon à l'écran et les gestes qui l'alimentent. Il est écrit AVANT
// l'affichage : quitter la page pendant un envoi ne perd rien.
import { useState } from 'react';
import {
  assigneeChange, useDeleteTeamTask, useRestoreTeamTask, useUpdateTeamTask, type AssigneeChange, type TeamTask,
} from '@/modules/team-projects';
import { EMPTY_DRAFT, readDraft, writeDraft, type ReviewDecision, type ReviewDraft } from './weekly-review-draft';
import type { ReviewRowActions } from './WeeklyReviewTaskRow';

export function useReviewDraft(orgId: string, me: string, scope: string) {
  const [draft, setDraft] = useState<ReviewDraft>(() => readDraft(orgId, me, scope));
  /** Le texte qui vient d'être enregistré ; le moindre changement l'oublie. */
  const [savedText, setSavedText] = useState<string | null>(null);

  const change = (apply: (d: ReviewDraft) => Pick<ReviewDraft, 'decisions' | 'text'>) => {
    const next = apply(readDraft(orgId, me, scope));
    writeDraft(orgId, me, scope, next);
    setDraft({ ...next, savedAt: new Date().toISOString() });
    setSavedText(null);
  };

  return {
    draft,
    savedText,
    edit: (text: string | null) => change((d) => ({ decisions: d.decisions, text })),
    record: (decision: ReviewDecision) =>
      change((d) => ({ text: d.text, decisions: [...d.decisions.filter((x) => x.taskId !== decision.taskId), decision] })),
    forget: (taskId: string) =>
      change((d) => ({ text: d.text, decisions: d.decisions.filter((x) => x.taskId !== taskId) })),
    markSaved: (text: string) => {
      writeDraft(orgId, me, scope, EMPTY_DRAFT);
      setDraft(EMPTY_DRAFT);
      setSavedText(text);
    },
  };
}

const previousOf = (task: TeamTask, assignees?: AssigneeChange) => ({ assigneeIds: task.assigneeIds, assignees, deadline: task.deadline ?? '' });

/** Réassigner, reporter, abandonner : les mutations de l'app, sous ses droits. */
export function useReviewActions(
  orgId: string,
  record: (decision: ReviewDecision) => void,
  forget: (taskId: string) => void,
): ReviewRowActions {
  const updateTask = useUpdateTeamTask(orgId);
  const deleteTask = useDeleteTeamTask(orgId);
  const restoreTask = useRestoreTeamTask(orgId);
  return {
    reassign: async (task, member) => {
      await updateTask.mutateAsync({ taskId: task.id, input: { assignees: assigneeChange(task.assigneeIds, [member.userId]) } });
      record({ taskId: task.id, name: task.name, kind: 'reassigned', person: member.displayName, previous: previousOf(task, assigneeChange([member.userId], task.assigneeIds)) });
    },
    postpone: async (task, day) => {
      await updateTask.mutateAsync({ taskId: task.id, input: { deadline: day } });
      record({ taskId: task.id, name: task.name, kind: 'postponed', day, previous: previousOf(task) });
    },
    abandon: async (task) => {
      // Corbeille (mig. 152), jamais une suppression : « Annuler » la rend.
      await deleteTask.mutateAsync(task.id);
      record({ taskId: task.id, name: task.name, kind: 'abandoned', previous: previousOf(task) });
    },
    undo: async (d) => {
      if (d.kind === 'abandoned') await restoreTask.mutateAsync(d.taskId);
      else {
        await updateTask.mutateAsync({
          taskId: d.taskId,
          input: d.kind === 'reassigned' ? { assignees: d.previous.assignees ?? { add: d.previous.assigneeIds, remove: [] } } : { deadline: d.previous.deadline },
        });
      }
      forget(d.taskId);
    },
  };
}
