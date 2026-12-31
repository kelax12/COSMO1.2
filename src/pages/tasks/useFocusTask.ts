import { useMemo } from 'react';
import type { Task } from '@/modules/tasks';
import { useTodayItems, type TodayItem } from '@/modules/today';
import { deadlineDayKey } from '@/lib/deadline';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import { useQuickFilter } from '@/components/task-table/quick-filter.store';
import { useSelectModeActive } from '@/components/task-table/select-mode.store';
import { useSearchOpen } from './search-open.store';
import { pickFocusTask } from './focus-task';

/** Une tâche personnelle, ou une tâche d'équipe qui m'est assignée et tombe avant. */
export type Focus = { source: 'personal'; task: Task } | { source: 'team'; item: TodayItem };
export const focusIdOf = (focus: Focus | null) => (focus ? (focus.source === 'team' ? focus.item.id : focus.task.id) : null);

interface PageState {
  searchTerm: string;
  showCompleted: boolean;
  selectingTasksForListId: string | null;
  selectedListId: string | null;
  selectedCategories: string[];
}

/**
 * La tâche en tête d'affiche, ou rien : ce qu'on a restreint (recherche, filtre
 * rapide, sélection, tâches terminées) se lit en liste. Une liste ou une
 * catégorie choisie écarte seulement les tâches d'équipe.
 */
export function useFocusTask(tasks: Task[], page: PageState): Focus | null {
  const isMobile = useIsMobile();
  const searchOpen = useSearchOpen();
  const { activeQuickFilter } = useQuickFilter();
  const selecting = useSelectModeActive();
  const { items } = useTodayItems();
  const off = !!page.searchTerm || page.showCompleted || !!page.selectingTasksForListId;
  const narrowed = !!page.selectedListId || page.selectedCategories.length > 0;
  const hidden = off || !isMobile || searchOpen || activeQuickFilter !== 'none' || selecting;

  return useMemo(() => {
    if (hidden) return null;
    const task = pickFocusTask(tasks);
    const team = narrowed ? undefined : items
      .filter((item) => item.source === 'team' && item.deadline)
      .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))[0];
    // À jour égal, la tâche personnelle : c'est la page des tâches de la personne.
    if (team && (!task?.deadline || (team.deadline ?? '') < deadlineDayKey(task.deadline))) return { source: 'team', item: team };
    return task && { source: 'personal', task };
  }, [tasks, items, hidden, narrowed]);
}
