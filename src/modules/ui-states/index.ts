// ═══════════════════════════════════════════════════════════════════
// UI-STATE MODULE - Public API
// ═══════════════════════════════════════════════════════════════════

// Types
export type { ColorSettings, PriorityRange, UIState, TaskSortPref, TaskSortPrefs } from './types';

// Constants
export {
  UI_STATE_STORAGE_KEY,
  PRIORITY_RANGE_KEY,
  TASK_SORT_PREFS_KEY,
  LAST_VISITED_PAGE_KEY,
  SORT_PREF_ALL_TASKS_KEY,
  DEFAULT_PRIORITY_RANGE,
  DEFAULT_COLOR_SETTINGS,
} from './constants';

// Hooks
export {
  usePriorityRange,
  useColorSettings,
  useTaskSortPrefs,
  useLastVisitedPage,
  getLastVisitedPage,
} from './hooks';
