import React from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { useT } from '@/i18n/useT';
import CategoryFilterMenu, { selectedCategory } from './CategoryFilterMenu';
import { SCOPES, SCOPE_LABEL_KEY, type OKRFilterBarProps } from './okr-scope';

/**
 * Filtres de la page Objectifs (perso) : recherche par nom, catégorie en menu
 * déroulant (choix unique, une racine emporte ses sous-catégories) et portée
 * Tout / Perso / Entreprise, comme la page Tâches. Remplace les pastilles.
 */
const OKRFilterBar: React.FC<OKRFilterBarProps> = ({
  query, onQuery, scope, onScope, ...category
}) => {
  const { t } = useT('okr');
  const selected = selectedCategory(category.categories, category.activeCategoryIds);

  return (
    <div className="flex flex-wrap items-center gap-2 mb-6" data-tutorial-id="okr-category-filter" data-guide-id="perso-okr-categories">
      <label className="relative flex-1 min-w-[180px] max-w-sm">
        <span className="sr-only">{t('filters.searchLabel')}</span>
        <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-[rgb(var(--color-text-muted))]" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={t('filters.searchPlaceholder')}
          className="w-full h-10 pl-9 pr-8 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-sm text-[rgb(var(--color-text-primary))] placeholder:text-[rgb(var(--color-text-muted))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))] [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button type="button" onClick={() => onQuery('')} aria-label={t('filters.clearSearch')}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-primary))]">
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </label>

      <CategoryFilterMenu {...category}>
        <button
          type="button"
          aria-label={`${t('filters.categoryAria')} : ${selected ? selected.name : t('categories.allLong')}`}
          className="inline-flex items-center gap-2 h-11 md:h-10 px-3 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-sm font-medium text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] transition-colors"
        >
          {selected && <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: category.resolveColor(selected.color) }} aria-hidden="true" />}
          <span className="truncate max-w-[180px]">{selected ? selected.name : t('categories.allLong')}</span>
          <ChevronDown size={16} aria-hidden="true" className="text-[rgb(var(--color-text-muted))]" />
        </button>
      </CategoryFilterMenu>

      {scope && onScope && (
        <div role="group" aria-label={t('filters.scopeAria')} className="ml-auto inline-flex items-center rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-0.5">
          {SCOPES.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onScope(value)}
              aria-pressed={scope === value}
              className={`inline-flex items-center min-h-11 md:min-h-0 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                scope === value
                  ? 'bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]'
                  : 'text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]'
              }`}
            >
              {t(SCOPE_LABEL_KEY[value])}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default OKRFilterBar;
