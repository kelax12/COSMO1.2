import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import {
  useTeamSubtasks, useCreateTeamSubtask, useUpdateTeamSubtask, useDeleteTeamSubtask,
} from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import { LoadFailed } from './LoadFailed';

interface TeamSubtasksSectionProps {
  taskId: string;
  /** Sans le droit de modifier la tâche : les étapes se lisent. */
  readOnly: boolean;
}

/**
 * Checklist d'une tâche d'équipe (mig. 092), écrite tout de suite.
 *
 * Existe pour que « Refondre la page tarifs » puisse porter ses cinq étapes
 * sans créer cinq tâches parasites, qui polluaient toutes les mesures : la
 * vélocité comptait cinq complétions pour un livrable.
 */
const TeamSubtasksSection = ({ taskId, readOnly }: TeamSubtasksSectionProps) => {
  const { t } = useT('org');
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);

  // C-40 : sans `isLoading`, le premier rendu AFFIRME une absence qu'il ne connaît pas encore.
  const { data: subtasks = [], isLoading, isLoadingError, refetch } = useTeamSubtasks(taskId);
  const createSubtask = useCreateTeamSubtask(taskId);
  const updateSubtask = useUpdateTeamSubtask(taskId);
  const deleteSubtask = useDeleteTeamSubtask(taskId);
  const doneCount = subtasks.filter((s) => s.completed).length;

  const submitDraft = () => {
    const title = draft.trim();
    if (!title) return;
    createSubtask.mutate({ title, position: subtasks.length }, {
      // Refusée : le champ revient avec le texte, sauf si une autre étape est déjà en cours de frappe.
      onError: () => { setDraft((current) => current || title); setAdding(true); },
    });
    // Vidé tout de suite : on enchaîne généralement plusieurs étapes d'affilée,
    // attendre la réponse serveur casserait ce rythme de saisie.
    setDraft('');
  };

  if (isLoadingError) return <LoadFailed when message={t('taskModal.subtasksFailed')} onRetry={() => void refetch()} />;
  if (isLoading || (readOnly && subtasks.length === 0)) return null;

  return (
    <>
      <div className="flex items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">
        {t('taskModal.subtasksTitle')}
        {subtasks.length > 0 && (
          <span className="ml-2 text-label font-normal tabular-nums text-[rgb(var(--color-text-muted))]">
            {t('taskModal.subtasksProgress', { done: doneCount, total: subtasks.length })}
          </span>
        )}
      </h3>
      {!readOnly && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2.5 text-label font-semibold text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))] md:min-h-9"
        >
          <Plus size={14} aria-hidden="true" /> {t('taskModal.subtasksAdd')}
        </button>
      )}
      </div>

      {subtasks.length > 0 && (
        <ul>
          {subtasks.map((subtask) => (
            <li key={subtask.id} className="group flex items-center rounded-lg hover:bg-[rgb(var(--color-hover))]">
              <button
                type="button"
                disabled={readOnly}
                onClick={() => updateSubtask.mutate({ subtaskId: subtask.id, input: { completed: !subtask.completed } })}
                aria-label={t('taskModal.subtasksToggle', { title: subtask.title })}
                aria-pressed={subtask.completed}
                className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center md:h-9"
              >
                <span className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 ${subtask.completed ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-[rgb(var(--color-text-muted))]'}`}>
                  {subtask.completed && <Check size={11} strokeWidth={3} aria-hidden="true" />}
                </span>
              </button>
              <span className={`min-w-0 flex-1 break-words py-1.5 text-sm ${subtask.completed ? 'text-[rgb(var(--color-text-muted))] line-through' : 'text-[rgb(var(--color-text-primary))]'}`}>
                {subtask.title}
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => deleteSubtask.mutate(subtask.id)}
                  aria-label={t('taskModal.subtasksDelete', { title: subtask.title })}
                  // Visible au doigt, où il n'y a pas de survol ; discret à la souris, jamais retiré du DOM.
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:text-red-500 focus-visible:opacity-100 md:h-9 md:w-9 md:opacity-0 md:group-hover:opacity-100"
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!readOnly && adding && (
        <input
          type="text"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            e.preventDefault();
            submitDraft();
          }}
          onBlur={() => { submitDraft(); setAdding(false); }}
          placeholder={t('taskModal.subtasksPlaceholder')}
          aria-label={t('taskModal.subtasksAdd')}
          maxLength={200}
          className="h-11 w-full bg-[rgb(var(--color-surface))] px-3 text-sm text-[rgb(var(--color-text-primary))] md:h-10"
        />
      )}
    </>
  );
};

export default TeamSubtasksSection;
