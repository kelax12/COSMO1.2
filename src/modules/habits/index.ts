// ═══════════════════════════════════════════════════════════════════
// HABITS MODULE - Public API
// ═══════════════════════════════════════════════════════════════════

// Types
export type { Habit, CreateHabitInput, UpdateHabitInput, HabitFrequency, HabitScheduleChange } from './types';

// Jours prévus (mig. 254) : « ce jour est-il prévu ? », historique daté.
export {
  ALL_WEEK_DAYS,
  isEveryDay,
  isHabitScheduledOn,
  normalizeScheduledDays,
  nextScheduleHistory,
  scheduledDaysOn,
  scheduleOf,
} from './schedule';

// Constants
export { habitKeys, HABITS_STORAGE_KEY, HABIT_COMPLETIONS_STORAGE_KEY } from './constants';

// Repository interface
export type { IHabitsRepository } from './repository';

// Repository implementations
// Dépôt de démo NON réexporté : le baril est importé par le shell,
// la réexportation ramenait le dépôt dans le chunk d'ENTRÉE alors que la fabrique
// le charge à la demande (`src/lib/demo-repositories.ts`).
export { SupabaseHabitsRepository } from './supabase.repository';

// React Query hooks
export {
  useHabits,
  useLoadAllHabits,
  useCreateHabit,
  useUpdateHabit,
  useDeleteHabit,
  useToggleHabitCompletion,
} from './hooks';

// Tâche créée chaque jour prévu (mig. 265).
export { useHabitAutoTasks, useHabitAutoTask, habitAutoTaskKeys } from './auto-task.hooks';
export type { HabitAutoTask } from './auto-task.repository';
export { dueAutoTasks, autoTaskInput } from './auto-task';

// Restauration (« Annuler ») — impose l'identifiant d'origine, cf. R-08.
export { useRestoreHabit } from './restore.hooks';

// ═══════════════════════════════════════════════════════════════════
// DERIVED HOOKS (Performance Optimized)
// ═══════════════════════════════════════════════════════════════════

// 🗑️ `hooks.derived.ts` a été SUPPRIMÉ (C-49) : ses cinq
// sélecteurs n'avaient aucun consommateur. Le fichier était orphelin EN
// ENTIER. Cf. la note du baril `tasks`.
