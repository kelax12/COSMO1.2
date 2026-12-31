import { createContext, useMemo } from 'react';
import type { TaskList } from '@/modules/lists';
import type { Task } from '@/modules/tasks';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import { todayKeyInTz } from '@/lib/timezone';
import { VIRTUAL_TODAY_ID } from './task-page-filter';
import { focusIdOf, type Focus } from './useFocusTask';

/** Ce que la page Tâches dit à la liste du téléphone, sans passer par `TaskTable`. */
export interface MobileListInfo {
  /** Tâche en tête d'affiche : la liste ne la répète pas juste en dessous. */
  focusId: string | null;
  /** Liste ouverte. En changer remplace les lignes d'un coup, sans les animer. */
  listId: string | null;
  /** Choisir des tâches existantes à ranger dans la liste ouverte. Absent : elle se remplit seule. */
  onPickTasks?: () => void;
  /** Ce qu'une tâche créée depuis la liste ouverte porte d'emblée, pour y apparaître. */
  draft?: Partial<Task>;
  draftListIds?: string[];
}

export const MobileListContext = createContext<MobileListInfo>({ focusId: null, listId: null });

/** Vide sur ordinateur : rien n'y change. */
export function useMobileListInfo({ focus, lists, selectedListId, startSelectingTasks }: {
  focus: Focus | null;
  lists: TaskList[];
  selectedListId: string | null;
  startSelectingTasks: (listId: string) => void;
}): MobileListInfo {
  const isMobile = useIsMobile();
  const focusId = focusIdOf(focus);
  const today = selectedListId === VIRTUAL_TODAY_ID;
  // Une liste intelligente se remplit par sa règle : on n'y range rien à la main.
  const manual = lists.some((list) => list.id === selectedListId && list.type !== 'smart');
  return useMemo(() => {
    if (!isMobile || !selectedListId) return { focusId, listId: null };
    return {
      focusId,
      listId: selectedListId,
      onPickTasks: today || manual ? () => startSelectingTasks(selectedListId) : undefined,
      draft: today ? { deadline: todayKeyInTz() } : undefined,
      draftListIds: manual ? [selectedListId] : undefined,
    };
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    `startSelectingTasks` est recréée à chaque rendu ; elle ne lit que des setters. */
  }, [isMobile, focusId, selectedListId, today, manual]);
}
