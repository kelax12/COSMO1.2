// ═══════════════════════════════════════════════════════════════════
// TASKS MODULE - Public API
// ═══════════════════════════════════════════════════════════════════

// Types
export type { Task, Subtask, TaskDependency, CreateTaskInput, UpdateTaskInput, TaskFilters, TaskStatus, TaskHealth, TaskRecurrence } from './types';

// Statut <-> terminee (mig. 214) : miroir pur du trigger, cf. son en-tete.
export { applyStatusSync, effectiveStatus } from './status-sync';

// Récurrence (#26) — helpers purs
export { nextOccurrenceDeadline, buildNextOccurrence } from './recurrence';

// Constants
export { taskKeys, TASKS_STORAGE_KEY, TASK_DEPENDENCIES_STORAGE_KEY } from './constants';

// Repository interface
export type { ITasksRepository } from './repository';

// Repository implementations
// Dépôt de démo NON réexporté : le baril est importé par le shell,
// la réexportation ramenait le dépôt dans le chunk d'ENTRÉE alors que la fabrique
// le charge à la demande (`src/lib/demo-repositories.ts`).
export { SupabaseTasksRepository } from './supabase.repository';

// ═══════════════════════════════════════════════════════════════════
// READ HOOKS
// ═══════════════════════════════════════════════════════════════════
export {
  useTasks,
  useTask,
  usePendingSharedTasks,
  usePendingTasks,
  useTaskDependencies,
  // V14.1 (PER-01) : lectures au-delà du jeu de travail.
  useTaskArchive,
  useTaskSubset,
  useTaskCount,
  useLoadAllTasks,
  useKnownTask,
  useTasksIncluding,
  ARCHIVE_PAGE_SIZE,
} from './hooks';
export type { TaskQuery } from './task-query';
export { RECENT_COMPLETED_DAYS, workingSetSince } from './working-set';

// ═══════════════════════════════════════════════════════════════════
// WRITE HOOKS
// ═══════════════════════════════════════════════════════════════════
export {
  useCreateTask,
  useUpdateTask,
  useDeleteTask,
  useToggleTaskComplete,
  useToggleTaskBookmark,
  useAddTaskDependency,
  useRemoveTaskDependency,
} from './hooks';

// 🗑️ `hooks.derived.ts` a été SUPPRIMÉ (C-49). Ses huit
// sélecteurs — `useTasksByStatus`, `useTasksByCategory`, `useTasksByPriority`,
// `useTaskStats`, `useSearchTasks`, `useTasksInPriorityRange`,
// `useTasksDueWithinDays`, `useTaskLookup` — étaient exportés sans qu'aucun
// écran ne les monte. Le fichier était orphelin EN ENTIER.
//
// ❌ Ne pas les recréer « pour la performance ». C'était l'intitulé de la
// section (« Performance Optimized ») et c'est un contresens : un `useMemo`
// sur une donnée déjà chargée ne fait économiser aucune requête. Un écran qui
// a besoin d'un sous-ensemble le calcule là où il l'affiche, et le jour où
// deux écrans veulent le MÊME sous-ensemble, il se factorise contre eux deux.

// Restauration d'un « Annuler » — fichier separe, cf. son en-tete.
export { useRestoreTask } from './restore.hooks';
export { useCreateTaskOnce } from './auto-create.hooks';
