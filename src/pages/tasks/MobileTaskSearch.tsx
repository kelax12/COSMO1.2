import React from 'react';
import { AlertTriangle, Archive, Bookmark, Check, CheckCircle2, CheckSquare, List, Search, Sparkles, Users, X } from 'lucide-react';
import { TouchTarget } from '@/components/mobile';
import { useQuickFilter } from '@/components/task-table/quick-filter.store';
import { requestSelectMode, useSelectModeActive } from '@/components/task-table/select-mode.store';
import type { QuickFilter } from '@/components/task-table/TaskQuickFilters';
import { useTaskCount } from '@/modules/tasks';
import type { TaskList } from '@/modules/lists';
import { VIRTUAL_TODAY_ID } from './task-page-filter';
import { SEARCH_INPUT_ID, closeTaskSearch, useSearchOpen } from './search-open.store';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';

/**
 * Recherche de la page Tâches, MOBILE UNIQUEMENT, ouverte par la loupe de l'en-tête (`openTaskSearch`).
 * Elle vit DANS la page : le champ prend la place de l'en-tête et y reste collé, les suggestions puis les résultats défilent dessous.
 * ❌ Pas de surface `fixed` ni de champ ancré au clavier : Safari iOS déplace la page pour montrer le champ, et les deux décalages s'ajoutaient.
 * Les cinq suggestions sont les pastilles de `TaskQuickFilters` (store partagé) ; le filtre actif se retire par `ActiveQuickFilterChip`.
 */

interface Props {
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  /** De quoi proposer les listes en plus des filtres : quatre valeurs groupées, elles ne se comprennent qu'ensemble. */
  listPicker: {
    lists: TaskList[];
    selectedListId: string | null;
    onSelect: (listId: string) => void;
    /** « Aujourd'hui » peut etre masquee par la personne : on ne la propose pas. */
    todayHidden: boolean;
  };
}

const FILTERS: { value: Exclude<QuickFilter, 'none'>; labelKey: KeyOf<'tasks'>; icon: React.ElementType }[] = [
  { value: 'bookmarked', labelKey: 'table.quickFilter.bookmarked', icon: Bookmark },
  { value: 'completed', labelKey: 'table.quickFilter.completedShort', icon: CheckCircle2 },
  { value: 'overdue', labelKey: 'table.quickFilter.overdue', icon: AlertTriangle },
  { value: 'collaboration', labelKey: 'table.quickFilter.collaboration', icon: Users },
];

/** Une suggestion APPLIQUE et referme : l'écran filtré est la réponse. */
const SuggestionRow: React.FC<{ label: string; icon: React.ElementType; active?: boolean; onPick: () => void }> = ({
  label, icon: Icon, active, onPick,
}) => (
  <li className="border-t border-[rgb(var(--color-border-muted))] first:border-t-0">
    <button
      type="button"
      onClick={() => { onPick(); closeTaskSearch(); }}
      aria-pressed={active}
      className="flex min-h-[52px] w-full items-center gap-3.5 text-left"
    >
      <Icon size={22} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
      <span className="min-w-0 flex-1 truncate text-body font-medium text-[rgb(var(--color-text-primary))]">{label}</span>
      {active && <Check size={20} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent))]" />}
    </button>
  </li>
);

const MobileTaskSearch: React.FC<Props> = ({ searchTerm, onSearchTermChange, listPicker }) => {
  const { t } = useT('tasks');
  const { t: tCommon } = useT('common');
  const open = useSearchOpen();
  const { activeQuickFilter, toggleQuickFilter } = useQuickFilter();
  const { data: archivedCount = 0 } = useTaskCount({ archived: true }, { enabled: open });
  // On ne cherche pas une tâche pendant qu'on en coche cinq.
  const selectModeActive = useSelectModeActive();
  if (!open || selectModeActive) return null;

  const showArchive = archivedCount > 0 || activeQuickFilter === 'archived';
  const cancel = () => { onSearchTermChange(''); closeTaskSearch(); };

  return (
    <div
      role="search"
      aria-label={t('search.dialogAria')}
      className="contents md:hidden"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); cancel(); } }}
    >
      <div className="m-on-tone sticky top-0 z-30 -mx-gutter mb-2 flex items-center gap-1 bg-[rgb(var(--color-background))] py-1.5 pl-gutter pr-2">
        {/* La forme est portée par le conteneur : `index.css` impose un cadre à tout `input`. */}
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[12px] bg-[rgb(var(--color-chip-page))] pl-3.5">
          <Search size={18} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
          <input
            id={SEARCH_INPUT_ID}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={searchTerm}
            onChange={(e) => onSearchTermChange(e.target.value)}
            // « Rechercher » replie le clavier, les résultats restent.
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            placeholder={t('search.placeholder')}
            aria-label={t('filter.searchByName')}
            className="no-input-chrome min-w-0 flex-1 bg-transparent text-body text-[rgb(var(--color-text-primary))] placeholder:text-[rgb(var(--color-text-muted))] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {searchTerm !== '' && (
            <TouchTarget
              aria-label={t('actions.clearSearch')}
              onClick={() => { onSearchTermChange(''); document.getElementById(SEARCH_INPUT_ID)?.focus(); }}
            >
              <X size={18} aria-hidden="true" />
            </TouchTarget>
          )}
        </div>
        <button type="button" onClick={cancel} className="min-h-touch shrink-0 px-2 text-body font-medium text-[rgb(var(--color-accent))]">
          {tCommon('actions.cancel')}
        </button>
      </div>

      {searchTerm.trim() === '' && (
        <ul className="m-sheet">
          {!listPicker.todayHidden && (
            <SuggestionRow
              label={t('filters.today')} icon={Sparkles}
              active={listPicker.selectedListId === VIRTUAL_TODAY_ID}
              onPick={() => listPicker.onSelect(VIRTUAL_TODAY_ID)}
            />
          )}
          {FILTERS.map((filter) => (
            <SuggestionRow
              key={filter.value} label={t(filter.labelKey)} icon={filter.icon}
              active={activeQuickFilter === filter.value}
              onPick={() => toggleQuickFilter(filter.value)}
            />
          ))}
          {listPicker.lists.map((list) => (
            <SuggestionRow
              key={list.id} label={list.name} icon={List}
              active={listPicker.selectedListId === list.id}
              onPick={() => listPicker.onSelect(list.id)}
            />
          ))}
          <SuggestionRow label={t('table.select')} icon={CheckSquare} onPick={requestSelectMode} />
          {showArchive && (
            <SuggestionRow
              label={t('table.quickFilter.archived')} icon={Archive}
              active={activeQuickFilter === 'archived'}
              onPick={() => toggleQuickFilter('archived')}
            />
          )}
        </ul>
      )}
    </div>
  );
};

export default MobileTaskSearch;
