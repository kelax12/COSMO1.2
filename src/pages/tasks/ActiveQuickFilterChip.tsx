import React from 'react';
import { X } from 'lucide-react';
import { FilterChip } from '@/components/mobile';
import { setQuickFilter, useQuickFilter } from '@/components/task-table/quick-filter.store';
import type { QuickFilter } from '@/components/task-table/TaskQuickFilters';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';

const LABEL_KEY: Record<Exclude<QuickFilter, 'none'>, KeyOf<'tasks'>> = {
  bookmarked: 'table.quickFilter.bookmarked',
  completed: 'table.quickFilter.completedShort',
  overdue: 'table.quickFilter.overdue',
  collaboration: 'table.quickFilter.collaboration',
  archived: 'table.quickFilter.archived',
};

/**
 * 🔴 Sur mobile, seul retour à toutes les tâches une fois un filtre rapide
 * choisi dans la recherche : la barre de pastilles n'y est pas rendue.
 */
const ActiveQuickFilterChip: React.FC = () => {
  const { t } = useT('tasks');
  const { activeQuickFilter } = useQuickFilter();
  if (activeQuickFilter === 'none') return null;
  const name = t(LABEL_KEY[activeQuickFilter]);
  return (
    <div className="mt-2 md:hidden">
      <FilterChip active onClick={() => setQuickFilter('none')} aria-label={t('search.clearQuickFilter', { name })}>
        {name}
        <X size={16} aria-hidden="true" />
      </FilterChip>
    </div>
  );
};

export default ActiveQuickFilterChip;
