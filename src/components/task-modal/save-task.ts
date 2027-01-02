import { toast } from '@/lib/toast';
import { translator } from '@/i18n/useT';
import type {
  useCreateTask,
  useUpdateTask,
  CreateTaskInput,
  UpdateTaskInput,
  Task,
  Subtask,
  TaskRecurrence,
  TaskStatus,
  TaskHealth,
  useAddTaskDependency,
} from '@/modules/tasks';
import { deadlineDayKey } from '@/lib/deadline';
import type { useAddTaskToList, useRemoveTaskFromList, useLists } from '@/modules/lists';
import type { useFriends, useShareTask, useUnshareTask } from '@/modules/friends';

export interface TaskSaveFormData {
  name: string;
  description: string;
  priority: number;
  category: string;
  deadline: string;
  estimatedTime: number;
  completed: boolean;
  bookmarked: boolean;
  isFromOKR: boolean;
  /** Lien vers un Key Result OKR (#28) — '' = aucun. */
  krId: string;
  /** Récurrence (#26) — 'none' par défaut. */
  recurrence: TaskRecurrence;
  /** Sous-tâches saisies pendant la création (#12) — [] en édition. */
  subtasks?: Subtask[];
  /** Statut et état choisis en création (mig. 214). Absents = valeurs par défaut. */
  status?: TaskStatus;
  health?: TaskHealth | null;
  /** Tâches qui bloquent celle-ci, reliées juste après la création (mig. 132). */
  blockedByIds?: string[];
  /** Tâches que celle-ci bloque, reliées au même moment. */
  blocksIds?: string[];
}

/** Fiche de création vierge. Les sous-tâches n'y vivent qu'en création (#12) : en édition, `SubtaskChecklist` écrit aussitôt. */
export const EMPTY_TASK_FORM: TaskSaveFormData & { subtasks: Subtask[] } = {
  name: '',
  description: '',
  priority: 0,
  category: '',
  deadline: '',
  estimatedTime: 0,
  completed: false,
  bookmarked: false,
  isFromOKR: false,
  krId: '',
  recurrence: 'none',
  subtasks: [],
};

/** Les champs de la fiche tels que la tâche les porte à l'ouverture. */
export function openedTaskForm(task: Task): TaskSaveFormData & { subtasks: Subtask[] } {
  return {
    name: task.name || '',
    description: task.description || '',
    priority: task.priority ?? 0,
    category: task.category || '',
    deadline: deadlineDayKey(task.deadline),
    // Préserver 0 (= pas de durée) au lieu d'injecter un 30 min fantôme
    // qui se persistait silencieusement à la sauvegarde.
    estimatedTime: task.estimatedTime || 0,
    completed: task.completed || false,
    bookmarked: task.bookmarked || false,
    isFromOKR: (task as Task & { isFromOKR?: boolean }).isFromOKR || false,
    krId: task.krId || '',
    recurrence: task.recurrence || 'none',
    subtasks: [],
  };
}

/**
 * Ce que la personne a changé depuis l'ouverture, et rien d'autre : renvoyer
 * toute la fiche écraserait ce qu'une autre fenêtre a modifié entre-temps.
 *
 * 🔴 `completed` ne part jamais : la fiche ne l'édite pas, et le Statut (mig.
 * 214) peut cocher la tâche pendant qu'elle est ouverte. Une description
 * effacée part vide : absente, la base garderait l'ancienne.
 */
export function changedTaskFields(opened: TaskSaveFormData, current: TaskSaveFormData): UpdateTaskInput {
  const fields = (f: TaskSaveFormData) => ({
    name: f.name,
    description: f.description.trim(),
    priority: f.priority,
    category: f.category,
    deadline: f.deadline,
    estimatedTime: Number(f.estimatedTime),
    bookmarked: f.bookmarked,
    krId: f.krId,
    recurrence: f.recurrence ?? 'none',
  });
  const before = fields(opened);
  const after = fields(current);
  return Object.fromEntries(
    Object.entries(after).filter(([key, value]) => value !== before[key as keyof typeof before]),
  );
}

export interface TaskSaveDeps {
  isCreating: boolean;
  task?: Task;
  formData: TaskSaveFormData;
  /** Le formulaire à l'ouverture (édition) : seuls les écarts sont écrits. */
  opened: TaskSaveFormData | null;
  collaborators: string[];
  /** L'utilisateur a-t-il explicitement modifié les collaborateurs ? Si false,
   *  on saute toute synchro shared_tasks (évite de désassigner par erreur). */
  collaboratorsDirty: boolean;
  pendingInvitesLocal: string[];
  friends: NonNullable<ReturnType<typeof useFriends>['data']>;
  lists: NonNullable<ReturnType<typeof useLists>['data']>;
  selectedListIds: string[];
  isTaskOwner: boolean;
  existingShareIds: string[];
  createTaskMutation: ReturnType<typeof useCreateTask>;
  updateTaskMutation: ReturnType<typeof useUpdateTask>;
  addTaskToListMutation: ReturnType<typeof useAddTaskToList>;
  removeTaskFromListMutation: ReturnType<typeof useRemoveTaskFromList>;
  shareTaskMutation: ReturnType<typeof useShareTask>;
  addDependencyMutation?: ReturnType<typeof useAddTaskDependency>;
  unshareTaskMutation: ReturnType<typeof useUnshareTask>;
  computeValidationErrors: () => { [key: string]: string };
  setErrors: (errors: { [key: string]: string }) => void;
  onClose: () => void;
  /** Appelé après une CRÉATION réussie à la place de `onClose` — remet le
   *  formulaire à zéro sans fermer la popup (saisie rapide de plusieurs
   *  tâches à la suite). `onClose` reste utilisé pour la mise à jour. */
  onCreated: (task: Task) => void;
}

// Construit le payload de création d'une tâche depuis l'état du formulaire.
export function buildCreateTaskInput(
  formData: TaskSaveFormData,
  collaborators: string[],
  pendingInvitesLocal: string[],
): CreateTaskInput {
  return {
    name: formData.name,
    description: formData.description.trim() || undefined,
    priority: formData.priority,
    category: formData.category,
    // Le champ porte un JOUR ; on stocke l'instant de minuit dans le fuseau
    // de la personne. `new Date(jour).toISOString()` donnait minuit UTC, donc
    // la veille pour tout décalage négatif (risque R-01).
    deadline: formData.deadline,
    estimatedTime: Number(formData.estimatedTime),
    completed: formData.status ? formData.status === 'done' : formData.completed,
    status: formData.status,
    health: formData.health ?? undefined,
    bookmarked: formData.bookmarked,
    krId: formData.krId || undefined,
    recurrence: formData.recurrence ?? 'none',
    subtasks: formData.subtasks?.length ? formData.subtasks : undefined,
    isCollaborative: collaborators.length > 0,
    pendingInvites: pendingInvitesLocal,
  };
}

type CreateTaskWithSharesDeps = Pick<TaskSaveDeps,
  'formData' | 'collaborators' | 'pendingInvitesLocal' | 'friends'
  | 'createTaskMutation' | 'shareTaskMutation' | 'addDependencyMutation'
>;

// Crée la tâche puis partage les collaborateurs sélectionnés (hors invitations
// email en attente) — sans fermer la popup. Retourne la tâche créée. Partagé
// entre le flux « Créer la tâche » (runTaskSave) et la génération de lien à la
// volée (useTaskModal.onGenerateShareLink).
export async function createTaskWithShares(deps: CreateTaskWithSharesDeps): Promise<Task> {
  const { formData, collaborators, pendingInvitesLocal, friends, createTaskMutation, shareTaskMutation, addDependencyMutation } = deps;
  const newTask = await createTaskMutation.mutateAsync(
    buildCreateTaskInput(formData, collaborators, pendingInvitesLocal)
  );
  // Le partage réel passe par shared_tasks (plus de colonne `collaborators`).
  // On ignore les invitations email en attente — elles vivent dans
  // pendingInvites jusqu'à acceptation.
  if (newTask) {
    formData.blockedByIds?.forEach((dependsOnId) => {
      addDependencyMutation?.mutate({ taskId: newTask.id, dependsOnId });
    });
    formData.blocksIds?.forEach((taskId) => {
      addDependencyMutation?.mutate({ taskId, dependsOnId: newTask.id });
    });
    collaborators.forEach((userId) => {
      if (pendingInvitesLocal.includes(userId)) return;
      const friend = friends.find(
        f => (f.userId ?? f.id) === userId || f.id === userId
      );
      shareTaskMutation.mutate({
        taskId: newTask.id,
        friendId: userId,
        friendEmail: friend?.email,
        role: 'editor'
      });
    });
  }
  return newTask;
}

// Orchestration création / mise à jour d'une tâche + synchro listes + partages
// shared_tasks. Logique extraite verbatim de TaskModal (handleSave).
export async function runTaskSave(deps: TaskSaveDeps) {
  const {
    isCreating, task, formData, opened, collaborators, collaboratorsDirty, pendingInvitesLocal, friends,
    lists, selectedListIds, isTaskOwner, existingShareIds,
    createTaskMutation, updateTaskMutation, addTaskToListMutation,
    removeTaskFromListMutation, shareTaskMutation, unshareTaskMutation, addDependencyMutation,
    computeValidationErrors, setErrors, onClose, onCreated,
  } = deps;

  const validationErrors = computeValidationErrors();
  setErrors(validationErrors);
  if (Object.keys(validationErrors).length > 0) {
    // Affiche le premier message d'erreur en toast — sinon l'utilisateur
    // peut ne pas voir l'erreur inline cachée plus haut dans le modal.
    toast.error(Object.values(validationErrors)[0]);
    return;
  }
  if (!isCreating && !task) return;

  if (isCreating) {
    try {
      const newTask = await createTaskWithShares({
        formData, collaborators, pendingInvitesLocal, friends,
        createTaskMutation, shareTaskMutation, addDependencyMutation,
      });
      // Listes sélectionnées en création (#23) — createTaskWithShares ne gère
      // que le partage, pas les listes : sans ceci, « Ajouter à une liste »
      // n'avait aucun effet à la création (seule l'édition les synchronisait).
      selectedListIds.forEach(listId => {
        addTaskToListMutation.mutate({ taskId: newTask.id, listId });
      });
      onCreated(newTask);
    } catch (err) {
      console.error('Error creating task:', err);
      setErrors({ general: translator('tasks').t('modal.createError') });
    }
  } else if (task) {
    const updates: UpdateTaskInput = {
      ...changedTaskFields(opened ?? openedTaskForm(task), formData),
      ...(collaboratorsDirty && {
        isCollaborative: collaborators.length > 0,
        pendingInvites: pendingInvitesLocal,
      }),
    };

    const afterSave = () => {
      // Sync lists
      const currentListIds = lists.filter(l => l.taskIds.includes(task.id)).map(l => l.id);

      // Add to new lists
      selectedListIds.forEach(listId => {
        if (!currentListIds.includes(listId)) {
          addTaskToListMutation.mutate({ taskId: task.id, listId });
        }
      });

      // Remove from deselected lists
      currentListIds.forEach(listId => {
        if (!selectedListIds.includes(listId)) {
          removeTaskFromListMutation.mutate({ taskId: task.id, listId });
        }
      });

      // Seul le propriétaire gère les partages (RLS le rejetterait pour un
      // destinataire de toute façon). On saute toute écriture shared_tasks
      // quand l'utilisateur n'est pas propriétaire.
      // On ne synchronise les partages QUE si l'utilisateur a explicitement
      // modifié les collaborateurs. Sinon `collaborators` peut être obsolète
      // (grants chargés après le début de l'édition) et on désassignerait
      // par erreur des collaborateurs intacts.
      if (isTaskOwner && collaboratorsDirty) {
        // Additions: nouveaux collaborateurs sélectionnés non encore
        // partagés (et qui ne sont pas des invitations email en attente).
        collaborators.forEach(userId => {
          if (pendingInvitesLocal.includes(userId)) return;
          if (!existingShareIds.includes(userId)) {
            // Find the friend's email so shareTask can resolve the
            // canonical auth.uid via profiles, even when userId is
            // actually a friends-table row id (no profile lookup yet).
            const friend = friends.find(
              f => (f.userId ?? f.id) === userId || f.id === userId
            );
            shareTaskMutation.mutate({
              taskId: task.id,
              friendId: userId,
              friendEmail: friend?.email,
              role: 'editor'
            });
          }
        });

        // Removals: grants shared_tasks dé-sélectionnés → on retire le
        // partage (pas de gate premium pour retirer).
        existingShareIds.forEach(shareId => {
          if (!collaborators.includes(shareId)) {
            unshareTaskMutation.mutate({ taskId: task.id, friendId: shareId });
          }
        });
      }

      onClose();
    };

    // Seules les listes ont bougé : la tâche elle-même n'a rien à écrire.
    if (Object.keys(updates).length === 0) {
      afterSave();
      return;
    }

    updateTaskMutation.mutate(
      { id: task.id, updates },
      {
        onSuccess: afterSave,
        onError: (err) => {
          console.error('Error saving task:', err);
          setErrors({ general: translator('tasks').t('modal.saveError') });
        }
      }
    );
  }
}
