import React, { useEffect, useRef } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { FilterChip, SCROLL_ROW, TouchTarget } from '@/components/mobile';
import { useT } from '@/i18n/useT';
import CategoryFilterMenu, { selectedCategory } from './CategoryFilterMenu';
import { SCOPES, SCOPE_LABEL_KEY, type OKRFilterBarProps } from './okr-scope';

/** Filtres de la page Objectifs sur téléphone : portée et catégorie en pastilles, champ de recherche à la demande. */
const MobileOKRFilters: React.FC<OKRFilterBarProps & { searching: boolean; onCloseSearch: () => void }> = ({
  query, onQuery, scope, onScope, searching, onCloseSearch, ...category
}) => {
  const { t } = useT('okr');
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = selectedCategory(category.categories, category.activeCategoryIds);
  useEffect(() => { if (searching) inputRef.current?.focus(); }, [searching]);

  return (
    <div className="m-on-tone mb-3 mt-2" data-tutorial-id="okr-category-filter">
      {(searching || !!query) && (
        // La forme est portée par le conteneur : `index.css` impose un cadre à tout `input`.
        <div className="mb-3 flex h-11 items-center gap-2 rounded-full bg-[rgb(var(--color-chip-page))] pl-4">
          <Search size={18} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            aria-label={t('filters.searchLabel')}
            placeholder={t('filters.searchPlaceholder')}
            className="no-input-chrome min-w-0 flex-1 bg-transparent text-body text-[rgb(var(--color-text-primary))] placeholder:text-[rgb(var(--color-text-muted))] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          <TouchTarget aria-label={t('filters.clearSearch')} onClick={() => { onQuery(''); onCloseSearch(); }}>
            <X size={18} aria-hidden="true" />
          </TouchTarget>
        </div>
      )}
      <div className={`-mx-gutter flex gap-2 px-gutter ${SCROLL_ROW}`}>
        {scope && onScope && SCOPES.map((value) => (
          <FilterChip key={value} active={scope === value} aria-pressed={scope === value} onClick={() => onScope(value)}>
            {t(SCOPE_LABEL_KEY[value])}
          </FilterChip>
        ))}
        <CategoryFilterMenu {...category}>
          <FilterChip
            active={!!selected}
            aria-label={`${t('filters.categoryAria')} : ${selected ? selected.name : t('categories.allLong')}`}
          >
            {selected ? selected.name : t('filters.categoryShort')}
            <ChevronDown size={16} aria-hidden="true" />
          </FilterChip>
        </CategoryFilterMenu>
      </div>
    </div>
  );
};

export default MobileOKRFilters;
