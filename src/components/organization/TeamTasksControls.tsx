// ═══════════════════════════════════════════════════════════════════
// UNE rangée de commandes au-dessus de la liste des tâches
//
// Vues rapides, recherche, « Filtres », tri, « Nouvelle tâche ». Tout le reste
// vit dans le panneau ; ce qui filtre reste visible dessous, une pastille
// retirable par filtre.
// ═══════════════════════════════════════════════════════════════════

import type { ReactNode } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import type { TeamProject } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import FilterChip from '@/components/mobile/FilterChip';
import { MobileFiltersButton, MobileFiltersSheet } from './MobileTeamTasks';
import type { OrgTaskFilters } from './task-filters';
import { activeFilterChips, quickViewOf, NEUTRAL_FILTERS, type QuickView } from './team-tasks-chips.helpers';
import { chipLabelOf } from './team-tasks-chips.labels';

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]';
const viewBtn = `inline-flex items-center gap-1 md:gap-1.5 min-h-11 md:min-h-9 px-1.5 md:px-2.5 rounded-lg border text-sm font-medium whitespace-nowrap ${focus}`;

interface TeamTasksControlsProps {
  filters: OrgTaskFilters;
  setFilters: (patch: Partial<OrgTaskFilters>) => void;
  currentUserId?: string;
  counts: Record<QuickView, number>;
  members: OrgMember[];
  teams: OrgTeam[];
  projects: TeamProject[];
  categoryNameOf: (id: string) => string | undefined;
  /** Liste (mig. 203) qui filtre, s'il y en a une. */
  activeListName?: string;
  onClearList: () => void;
  isMobile: boolean;
  panelOpen: boolean;
  onPanelOpenChange: (open: boolean) => void;
  panel: ReactNode;
  sort: ReactNode;
  create?: ReactNode;
  /** « 3 tâches affichées sur 34 », ou null. */
  shownLabel: string | null;
}

const TeamTasksControls = ({
  filters, setFilters, currentUserId, counts, members, teams, projects, categoryNameOf,
  activeListName, onClearList, isMobile, panelOpen, onPanelOpenChange, panel, sort, create, shownLabel,
}: TeamTasksControlsProps) => {
  const { t } = useT('portfolio');
  const { t: org } = useT('org');
  const view = quickViewOf(filters, currentUserId);

  const viewPatch: Record<QuickView, Partial<OrgTaskFilters>> = {
    all: NEUTRAL_FILTERS,
    mine: { ...NEUTRAL_FILTERS, assignees: currentUserId ? [currentUserId] : [] },
    overdue: { ...NEUTRAL_FILTERS, status: 'overdue' },
  };
  const viewLabel: Record<QuickView, string> = {
    all: t('lot7Tasks.viewAll'), mine: t('lot7Tasks.viewMine'), overdue: t('lot7Tasks.viewOverdue'),
  };
  const views: QuickView[] = currentUserId ? ['all', 'mine', 'overdue'] : ['all', 'overdue'];

  const labelContext = { t, filters, currentUserId, members, teams, projects, categoryNameOf };

  const chips = [
    // Sur bureau la recherche se lit dans son champ.
    ...activeFilterChips(filters, currentUserId)
      .filter((c) => isMobile || c.kind !== 'q')
      .map((c) => ({ key: c.kind as string, label: chipLabelOf(c.kind, labelContext), remove: () => setFilters(c.clear) })),
    ...(activeListName ? [{ key: 'list', label: t('lot7Tasks.chipList', { name: activeListName }), remove: onClearList }] : []),
  ];

  const search = (
    <div className="relative flex-1 min-w-[140px] md:max-w-xs">
      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[rgb(var(--color-text-muted))]" aria-hidden="true" />
      <input
        type="search"
        value={filters.q}
        onChange={(e) => setFilters({ q: e.target.value })}
        placeholder={org('projects.tasksTabSearchPlaceholder')}
        aria-label={org('projects.tasksTabSearchAria')}
        className="w-full h-11 md:h-9 pl-9 pr-2 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-sm text-[rgb(var(--color-text-primary))] focus:outline-none focus:border-[rgb(var(--color-accent-solid))]"
      />
    </div>
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 md:gap-2 md:flex-wrap">
        <div role="group" aria-label={t('lot7Tasks.viewsAria')} className="flex items-center gap-1 max-md:gap-2 min-w-0 overflow-x-auto overscroll-x-contain hide-scrollbar p-0.5 max-md:-my-2.5 max-md:overflow-y-hidden max-md:px-0 max-md:py-3.5">
          {views.map((v) => (isMobile ? (
            <FilterChip key={v} active={view === v} aria-pressed={view === v} onClick={() => { setFilters(viewPatch[v]); onClearList(); }}>
              {viewLabel[v]} <span className="tabular-nums opacity-70">{counts[v]}</span>
            </FilterChip>
          ) : (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => { setFilters(viewPatch[v]); onClearList(); }}
              className={`${viewBtn} ${view === v
                ? 'border-[rgb(var(--color-accent))] bg-[rgb(var(--color-accent)/0.12)] text-[rgb(var(--color-accent))]'
                : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]'}`}
            >
              {viewLabel[v]} <span className="tabular-nums text-xs opacity-80">{counts[v]}</span>
            </button>
          )))}
        </div>
        {isMobile ? (
          <div className="ml-auto shrink-0">
            <MobileFiltersButton guideId="tasks-filters" activeCount={chips.length} onOpenChange={onPanelOpenChange} />
            <MobileFiltersSheet open={panelOpen} onOpenChange={onPanelOpenChange}>
              {/* La feuille ne défile pas d'elle-même : sans cela le bas du panneau est hors écran. */}
              <div className="flex flex-col gap-2.5 max-h-[calc(92vh-7rem)] overflow-y-auto overscroll-contain">
                {search}
                {sort}
                {panel}
              </div>
            </MobileFiltersSheet>
          </div>
        ) : (
          <>
            {search}
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                aria-expanded={panelOpen}
                data-guide-id="tasks-filters"
                onClick={() => onPanelOpenChange(!panelOpen)}
                className={`${viewBtn} border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] aria-expanded:bg-[rgb(var(--color-hover))]`}
              >
                <SlidersHorizontal size={15} aria-hidden="true" />
                {t('lot7Tasks.filters')}
                {chips.length > 0 && <span className="tabular-nums text-[rgb(var(--color-text-primary))]">{chips.length}</span>}
              </button>
              {sort}
              {create}
            </div>
          </>
        )}
      </div>

      {!isMobile && panelOpen && (
        <div role="region" aria-label={t('lot7Tasks.panelAria')} className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3">
          {panel}
        </div>
      )}

      {(chips.length > 0 || shownLabel) && (
        <div role="group" aria-label={t('lot7Tasks.activeAria')} className="flex items-center gap-1.5 flex-wrap">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={c.remove}
              aria-label={t('lot7Tasks.removeFilter', { name: c.label })}
              className={`inline-flex items-center gap-1 min-h-11 md:min-h-7 pl-2.5 pr-2 rounded-full bg-[rgb(var(--color-accent)/0.12)] text-[rgb(var(--color-accent))] text-xs font-medium ${focus}`}
            >
              {c.label}
              <X size={12} aria-hidden="true" />
            </button>
          ))}
          {chips.length > 0 && (
            <button
              type="button"
              onClick={() => { setFilters(NEUTRAL_FILTERS); onClearList(); }}
              className={`min-h-11 md:min-h-7 px-2 rounded-md text-xs font-medium text-[rgb(var(--color-text-muted))] underline ${focus}`}
            >
              {t('lot7Tasks.clearAll')}
            </button>
          )}
          {shownLabel && <span className="text-xs text-[rgb(var(--color-text-muted))]">{shownLabel}</span>}
        </div>
      )}
    </div>
  );
};

export default TeamTasksControls;
