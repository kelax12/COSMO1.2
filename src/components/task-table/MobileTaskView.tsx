import React, { useContext, useMemo } from 'react';
import type { TaskQuery } from '@/modules/tasks';
import { MobileListContext } from '@/pages/tasks/mobile-list.context';
import { useQuickFilter } from './quick-filter.store';
import { useT } from '@/i18n/useT';
import { VirtualizedTaskList, type UnifiedTaskRow } from './list';
import { withDaySections } from './mobile-sections';
import { ArchiveFeedMore } from './ArchiveLoadMore';
import { SeeCompletedButton } from './SeeCompletedButton';
import { endOfListVisible, type useArchiveView } from './useArchiveView';

/**
 * Maquette 50 : « La fin de la liste se dit ». Sans marqueur, on ne sait
 * jamais si l'on a tout vu ou si le chargement continue (liste virtualisée
 * au-delà de 50 items). Une ligne suffit, et elle porte le seul ailleurs qui
 * existe : les tâches terminées.
 */
function EndOfList({ count, showCompleted, onShowCompleted, completedQuery, hiddenCompletedCount }: {
  count: number;
  showCompleted: boolean;
  /** Ouvre (`true`) ou quitte (`false`) les terminées. */
  onShowCompleted?: (show: boolean) => void;
  completedQuery?: TaskQuery | null;
  hiddenCompletedCount: number;
}) {
  const { t, tp } = useT('tasks');
  return (
    <div className="pt-6 pb-2 text-center">
      <p className="text-label text-[rgb(var(--color-text-muted))]">
        {showCompleted
          ? tp('table.endOfListCompleted', count)
          : tp('table.endOfList', count)}
      </p>
      {onShowCompleted && (showCompleted ? (
        <button type="button" onClick={() => onShowCompleted(false)} className="mt-1 min-h-touch px-3 text-label font-semibold text-[rgb(var(--color-accent))]">
          {t('table.backToActive')}
        </button>
      ) : <SeeCompletedButton query={completedQuery} fallbackCount={hiddenCompletedCount} onShow={() => onShowCompleted(true)} />)}
    </div>
  );
}

interface Props {
  rows: UnifiedTaskRow[];
  rowProps: Omit<React.ComponentProps<typeof VirtualizedTaskList>, 'rows'>;
  addToListMode: boolean;
  archiveView: ReturnType<typeof useArchiveView>;
  showCompleted: boolean;
  /** Ouvre (`true`) ou quitte (`false`) les terminées. */
  onShowCompleted?: (show: boolean) => void;
  completedQuery?: TaskQuery | null;
  hiddenCompletedCount: number;
  /** Tri par échéance décroissante : les sections datées s'inversent. */
  reversed: boolean;
  /** Absent quand aucune tâche personnelle n'est en retard. */
  onSnoozeAll?: (deadline: string) => void;
}

/** Vue mobile de la liste : une section par jour, suite de l'archive, fin de liste. */
export default function MobileTaskView({
  rows, rowProps, addToListMode, archiveView, showCompleted, onShowCompleted, completedQuery, hiddenCompletedCount, reversed, onSnoozeAll,
}: Props) {
  // La tâche déjà montrée en grand en tête de page ne se répète pas ici.
  const { focusId, listId } = useContext(MobileListContext);
  const { activeQuickFilter } = useQuickFilter();
  // L'archive est une chronologie de ce qui est FAIT : l'échéance n'y range rien.
  const items = useMemo(
    () => (showCompleted || archiveView.active
      ? rows
      : withDaySections(focusId ? rows.filter((row) => row.task.id !== focusId) : rows, reversed)),
    [rows, focusId, showCompleted, archiveView.active, reversed],
  );
  return (
    <div className="md:hidden">
      {/* `key` : changer de liste ou de filtre remplace les lignes d'un coup. Sans elle,
          chacune sortait puis entrait en glissant (retour d'Axel). */}
      <VirtualizedTaskList key={`${listId}-${activeQuickFilter}-${showCompleted}`} rows={items} {...rowProps} onSnoozeAll={onSnoozeAll} />

      <ArchiveFeedMore feed={archiveView.feed} />

      {endOfListVisible(rows.length, addToListMode, archiveView) && (
        <EndOfList
          count={rows.length}
          showCompleted={showCompleted}
          onShowCompleted={onShowCompleted}
          completedQuery={completedQuery}
          hiddenCompletedCount={hiddenCompletedCount}
        />
      )}
    </div>
  );
}
