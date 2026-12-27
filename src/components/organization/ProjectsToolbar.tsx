// ═══════════════════════════════════════════════════════════════════
// Onglet Projets — barre d'outils
//
// « Comment je le regarde ? » (vue, colonnes, lignes, sélection) et « qu'est-ce
// que je crée ? ». « Qu'est-ce que je regarde ? » (personne, équipe, état,
// recherche) est passé dans `OrgTaskFilterBar`, la barre de
// filtres partagée avec l'onglet Tâches, et dans l'URL.
// ═══════════════════════════════════════════════════════════════════

import type { ReactNode } from 'react';
import { Plus, LayoutList, CalendarRange, Table2 } from 'lucide-react';
import { type ProjectsUiPrefs } from './team-projects.helpers';
import { useT } from '@/i18n/useT';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import OrgHeaderAction from './OrgHeaderAction';
import { PermissionGate } from './permission-hints';
import FilterPresets from './FilterPresets';
import { useOrgTaskFilters } from './task-filters';

interface ProjectsToolbarProps {
  prefs: ProjectsUiPrefs;
  updatePrefs: (patch: Partial<ProjectsUiPrefs>) => void;
  /** Droit `project.create` — affiche « Nouveau projet ». */
  /** Vue réellement affichée (le portefeuille peut s'imposer sans choix, M2). */
  effectiveView: ProjectsUiPrefs['view'];
  /** Utilisateur courant, pour le preset « Mes tâches ». Absent : pas de rangée de presets. */
  currentUserId?: string;
  /** Entre en sélection multiple : pastille « Sélectionner » après les préréglages. */
  onStartSelect?: () => void;
  /** Tri (Liste, Portefeuille), à droite de la ligne des vues. Absent : pas de tri. */
  sortControl?: ReactNode;
}

/** Onglet de vue — un mot, pas un carré : trois icônes de vue se ressemblent
 *  toutes, et leur `title` n'apparaît jamais sur écran tactile. */
const ViewTab = ({ active, onClick, label, Icon }: {
  active: boolean;
  onClick: () => void;
  label: string;
  Icon: typeof LayoutList;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    // Le libellé se replie sous 640 px : sans `aria-label`, le bouton n'aurait
    // plus aucun nom accessible là où il n'est plus qu'une icône.
    aria-label={label}
    className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]/60 ${
      active
        ? 'bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] shadow-sm max-md:bg-[rgb(var(--color-text-primary))] max-md:text-[rgb(var(--color-background))] max-md:shadow-none'
        : 'text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-secondary))]'
    }`}
  >
    {/* Maquette 250 : sur mobile, des vues NOMMÉES, sans icône. */}
    <Icon size={15} aria-hidden="true" className="max-md:hidden" />
    <span>{label}</span>
  </button>
);

const ProjectsToolbar = ({
  prefs, updatePrefs, effectiveView, currentUserId, onStartSelect, sortControl,
}: ProjectsToolbarProps) => {
  // Même état que la barre de filtres de l'onglet : l'URL (task-filters.ts).
  const { filters, setFilters } = useOrgTaskFilters('all');
  const { t: pf } = useT('portfolio');
  // Vue, préréglages puis
  // « Sélectionner » (même pastille), et le tri à droite ; `showArchived` reste sur la bascule contextuelle
  // du bas de liste, qui affiche le compte et n'existe que s'il y a des archives.
  const { timelineGroupBy } = prefs;
  const view = effectiveView;
  // Téléphone et ordinateur gardent chacun leur vue.
  const isMobile = useIsMobile();
  const chooseView = (next: ProjectsUiPrefs['mobileView']) =>
    updatePrefs(isMobile ? { mobileView: next, mobileViewChosen: true } : { view: next, viewChosen: true });

  const segBase = 'h-8 px-2.5 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]/60';
  const segOn = 'bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] shadow-sm max-md:bg-[rgb(var(--color-text-primary))] max-md:text-[rgb(var(--color-background))] max-md:shadow-none';
  const segOff = 'text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-secondary))]';

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* ── Vue, réglages rares ──────────────────────────────────── */}
      <div
        data-guide-id="projects-view"
        className="inline-flex rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-0.5 gap-0.5"
        role="group"
        aria-label={pf('toolbar.viewLabel')}
      >
        <ViewTab active={view === 'portfolio'} onClick={() => chooseView('portfolio')} label={pf('viewPortfolio')} Icon={Table2} />
        <ViewTab active={view === 'list'} onClick={() => chooseView('list')} label={pf('toolbar.viewList')} Icon={LayoutList} />
        <ViewTab active={view === 'timeline'} onClick={() => chooseView('timeline')} label={pf('toolbar.viewTimeline')} Icon={CalendarRange} />
      </div>

      {/* Axe des lignes du Planning — même geste, même vocabulaire que
          « Colonnes » du Tableau (onglet Tâches). N'existe QUE quand
          « Planning » est actif. */}
      {view === 'timeline' && (
        <div className="inline-flex items-center gap-1.5">
          <span className="hidden md:inline text-xs text-[rgb(var(--color-text-muted))]">{pf('toolbar.rowsLabel')}</span>
          <div
            className="inline-flex rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-0.5 gap-0.5"
            role="group"
            aria-label={pf('toolbar.rowsLabel')}
          >
            <button
              type="button"
              onClick={() => updatePrefs({ timelineGroupBy: 'project' })}
              aria-pressed={timelineGroupBy === 'project'}
              className={`${segBase} ${timelineGroupBy === 'project' ? segOn : segOff}`}
            >
              {pf('toolbar.groupByProject')}
            </button>
            <button
              type="button"
              onClick={() => updatePrefs({ timelineGroupBy: 'assignee' })}
              aria-pressed={timelineGroupBy === 'assignee'}
              className={`${segBase} ${timelineGroupBy === 'assignee' ? segOn : segOff}`}
            >
              {pf('toolbar.groupByAssignee')}
            </button>
          </div>
        </div>
      )}

      {/* Préréglages appliqués aux PROJETS (project-filters.ts). Bloquées
          exclue : c'est une lecture tâche par tâche. Le Tableau (kanban) est
          passé dans l'onglet Tâches. */}
      <FilterPresets filters={filters} setFilters={setFilters} defaultStatus="all" currentUserId={currentUserId} showBlocked={false} entity="projects" onToggleSelect={onStartSelect}
        hiddenKeys={view === 'timeline' ? ['overdue', 'thisWeek'] : []} />

      {/* Tri poussé à droite de la même ligne. */}
      {sortControl && <div className="ml-auto">{sortControl}</div>}
    </div>
  );
};

export default ProjectsToolbar;

/** La seule action créative de la page, seul bouton plein : sur la ligne de la
 *  recherche, alignée à droite. `PermissionGate` ne rend son
 *  enveloppe QUE si `reason` est défini. */
export const NewProjectButton = ({ canCreateProject, createDeniedReason, onNewProject, label, guideId }: {
  canCreateProject: boolean;
  createDeniedReason?: string;
  onNewProject: () => void;
  /** Libellé : « Nouveau projet » par défaut ; l'onglet Tâches y passe « Nouvelle tâche ». */
  label?: string;
  guideId?: string;
}) => {
  const { t } = useT('org');
  const text = label ?? t('projects.newProject');
  if (useIsMobile()) return <OrgHeaderAction label={text} onClick={onNewProject} disabled={!canCreateProject} guideId={guideId} />;
  return (
    <PermissionGate reason={canCreateProject ? undefined : createDeniedReason}>
      <button
        type="button"
        onClick={onNewProject}
        data-guide-id={guideId}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[rgb(var(--color-background))]"
        aria-label={text}
      >
        <Plus size={15} aria-hidden="true" />
        <span className="hidden sm:inline">{text}</span>
      </button>
    </PermissionGate>
  );
};
