// Fenêtre « Partager » d'une tâche sur grand écran (menu ⋯ → Collaborateur) :
// la section collaboration seule. La fiche elle-même est `TaskSheet`, qui
// partage ce contrat de props.
import React, { Suspense } from 'react';
import { X, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import type { Category } from '@/modules/categories';
import type { useCreateList } from '@/modules/lists';
import type { useCancelFriendRequest } from '@/modules/friends';
import type { Task } from '@/modules/tasks';
import { useT } from '@/i18n/useT';

const DesktopCollaboratorsStep = lazyWithRetry(() => import('./DesktopCollaboratorsStep'));

type TaskFormState = {
  name: string;
  description: string;
  priority: number;
  category: string;
  deadline: string;
  estimatedTime: number;
  completed: boolean;
  bookmarked: boolean;
  isFromOKR: boolean;
  krId: string;
  recurrence: import('@/modules/tasks').TaskRecurrence;
  subtasks: import('@/modules/tasks').Subtask[];
  status?: import('@/modules/tasks').TaskStatus;
  health?: import('@/modules/tasks').TaskHealth | null;
  blockedByIds?: string[];
  blocksIds?: string[];
};

export interface DesktopBodyProps {
  formData: TaskFormState;
  setFormData: React.Dispatch<React.SetStateAction<TaskFormState>>;
  handleInputChange: (field: string, value: string | number | boolean) => void;
  errors: { [key: string]: string };
  setErrors: React.Dispatch<React.SetStateAction<{ [key: string]: string }>>;
  okrFields: Record<string, boolean>;
  hasChanges: boolean;
  setHasChanges: React.Dispatch<React.SetStateAction<boolean>>;
  dRegister: (name: string) => (el: HTMLElement | null) => void;
  dTrigger: (missing: string[]) => void;
  dClear: (name: string) => void;
  collaboratorRef: React.RefObject<HTMLDivElement | null>;
  validateForm: () => boolean;
  isFormValid: () => boolean;
  missingStep1Fields: () => string[];
  categories: Category[];
  lists: Array<{ id: string; name: string; color: string; taskIds: string[]; type?: string; smartRule?: string; isDefault?: boolean; position?: number }>;
  selectedListIds: string[];
  setSelectedListIds: React.Dispatch<React.SetStateAction<string[]>>;
  createListMutation: ReturnType<typeof useCreateList>;
  isLoading: boolean;
  isCreating: boolean;
  handleClose: () => void;
  handleSave: () => void;
  handleDelete: () => void;
  isTaskOwner: boolean;
  task?: Task;
  /** Crée la tâche à la volée (création) pour générer le lien d'invitation. */
  onGenerateShareLink: () => Promise<string | null>;
  collaborators: string[];
  displayInfo: (id: string) => { name: string; email?: string; avatar?: string; isPending: boolean };
  pendingShareIds: Set<string>;
  handleRemoveCollaborator: (id: string) => void;
  emailInput: string;
  setEmailInput: React.Dispatch<React.SetStateAction<string>>;
  inputError: string | null;
  setInputError: React.Dispatch<React.SetStateAction<string | null>>;
  handleAddEmail: () => void;
  filteredFriends: Array<{ id: string; userId?: string; name: string; email: string; avatar?: string }>;
  collabIdOf: (f: { id: string; userId?: string }) => string;
  toggleCollaborator: (id: string) => void;
  sentRequests: Array<{ id: string; email: string; receiverId?: string }>;
  pendingInvitesLocal: string[];
  friends: Array<{ id: string; userId?: string; name: string; email: string; avatar?: string }>;
  cancelFriendRequestMutation: ReturnType<typeof useCancelFriendRequest>;
}

const SOLID = 'min-h-11 !border-0 bg-[rgb(var(--color-accent-solid))] !text-[rgb(var(--color-accent-solid-foreground))] hover:bg-[rgb(var(--color-accent-solid-hover))]';

const TaskModalDesktopBody: React.FC<DesktopBodyProps> = (p) => {
  const { t } = useT('taskModal');
  const { t: tCommon } = useT('common');
  const canSave = p.isTaskOwner && p.hasChanges && !p.isLoading;
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-2xl bg-[rgb(var(--color-surface))] shadow-2xl">
      <div className="flex shrink-0 items-center gap-2 border-b border-[rgb(var(--color-border))] py-2 pl-6 pr-3">
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold text-[rgb(var(--color-text-primary))]">{t('form.headingShare')}</h2>
        <button type="button" onClick={p.handleClose} aria-label={t('desktop.closeForm')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))]">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <form className="min-h-0 flex-1 overflow-y-auto bg-[rgb(var(--color-background))] p-6" onSubmit={(e) => { e.preventDefault(); if (canSave) p.handleSave(); }}>
        {p.errors.general && (
          <div role="alert" className="mb-6 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
            <AlertCircle size={16} aria-hidden="true" /> {p.errors.general}
          </div>
        )}
        <Suspense fallback={null}><DesktopCollaboratorsStep {...p} /></Suspense>
      </form>

      {/* Destinataire : « Fermer » ; propriétaire : « Enregistrer » les partages modifiés. */}
      <div className="flex shrink-0 justify-end gap-2 border-t border-[rgb(var(--color-border))] px-6 py-3">
        {p.isTaskOwner ? (
          <>
            <Button type="button" variant="ghost" size="lg" onClick={p.handleClose} disabled={p.isLoading} className="min-h-11">{tCommon('actions.cancel')}</Button>
            <Button type="button" size="lg" onClick={p.handleSave} disabled={!canSave} className={`${SOLID} ${canSave ? '' : '!opacity-40'}`}>
              {p.isLoading && <Loader2 size={16} className="animate-spin" data-icon="inline-start" />}
              {p.isLoading ? t('common.savingDots') : tCommon('actions.save')}
            </Button>
          </>
        ) : (
          <Button type="button" size="lg" onClick={p.handleClose} className={SOLID}>{tCommon('actions.close')}</Button>
        )}
      </div>
    </div>
  );
};

export default TaskModalDesktopBody;
