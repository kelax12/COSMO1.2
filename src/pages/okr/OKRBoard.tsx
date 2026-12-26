import React, { Suspense, useState } from 'react';
import { ChevronRight, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { recalcProgress } from '@/modules/okrs';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useCategories } from '@/modules/categories';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { canArchive, type Objective } from './okr-page-logic';
import ArchiveButton from './ArchiveButton';
import { krRatio, objectivePace } from './okr-board-logic';
import OKRListRow, { OKRGroup, OKRList, OKR_GROUP_TITLE } from './OKRListRow';
import OKRDetail, { type OKRDetailActions } from './OKRDetail';

const ProOKRList = lazyWithRetry(() => import('./ProOKRList'), ['okr', 'org']);

const GROUP = 'rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]';
/** Repère du tutoriel et du guide : le détail ouvert, sinon la liste. */
const FIRST_CARD = { 'data-tutorial-id': 'okr-first-card', 'data-guide-id': 'perso-okr-first-card' };

interface Props extends OKRDetailActions {
  objectives: Objective[];
  selectedId: string | null;
  /** `null` : l'objectif ouvert est recliqué, son détail se masque. */
  onSelect: (id: string | null) => void;
  /** Recherche de la page, en minuscules (vide = tout). */
  query: string;
  /** Aucun filtre posé : l'absence d'objectif n'est pas une recherche sans résultat. */
  unfiltered: boolean;
  showPro: boolean;
  /** Objectifs terminés, déjà filtrés : troisième groupe. */
  completedObjectives: Objective[];
  onCreate: () => void;
  /** Cible de l'animation du popup d'échéance. */
  completedRef?: React.Ref<HTMLButtonElement>;
}

const LATE = 'text-red-700 dark:text-red-400';
const PACE_COLOR = {
  overdue: LATE,
  late: LATE,
  ahead: 'text-emerald-700 dark:text-emerald-400',
  onTrack: 'text-[rgb(var(--color-text-secondary))]',
};

/** Tout à droite d'une ligne : modifier ou supprimer l'objectif sans ouvrir son détail. */
const ObjectiveMenu = ({ objective, onEdit, onDelete }: { objective: Objective } & Pick<OKRDetailActions, 'onEdit' | 'onDelete'>) => {
  const { t } = useT('okr');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('card.krActions', { title: objective.title })}
        className="flex size-9 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] transition-colors hover:bg-[rgb(var(--color-hover))] hover:text-[rgb(var(--color-text-primary))]"
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onEdit(objective.id)}>
          <Pencil size={16} aria-hidden="true" />{t('card.editObjective')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onDelete(objective.id)} className="text-[rgb(var(--color-error))]">
          <Trash2 size={16} aria-hidden="true" />{t('card.deleteObjective')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const ObjectiveItem = ({ objective, selected, wide, onSelect, action, reserveArchive }: {
  objective: Objective;
  selected: boolean;
  wide: boolean;
  onSelect: (id: string | null) => void;
  action: React.ReactNode;
  reserveArchive: boolean;
}) => {
  const { t, tp } = useT('okr');
  const { data: categories = [] } = useCategories();
  const { progress, completed: allReached } = recalcProgress(objective.keyResults);
  const pace = objectivePace(objective);
  const date = formatDate(new Date(objective.endDate), { day: 'numeric', month: 'long' });
  return (
    <OKRListRow
      title={objective.title}
      progress={progress}
      krs={{ done: objective.keyResults.filter((kr) => krRatio(kr) >= 1).length, total: objective.keyResults.length }}
      action={action}
      reserveArchive={reserveArchive}
      category={categories.find((c) => c.id === objective.category)}
      endDate={objective.endDate}
      wide={wide}
      selected={selected}
      onClick={() => onSelect(selected ? null : objective.id)}
      status={(
        objective.completed || allReached ? <span className={PACE_COLOR.ahead}>{t('completed.done')}</span> : <span className={PACE_COLOR[pace.kind]}>
          {pace.kind === 'overdue' && t('board.overdue')}
          {pace.kind === 'late' && tp('board.late', pace.count)}
          {pace.kind === 'ahead' && (wide ? t('board.aheadShort') : t('board.ahead', { date }))}
          {pace.kind === 'onTrack' && (wide ? t('board.onTrackShort') : t('board.onTrack', { date }))}
        </span>
      )}
    />
  );
};

/** Page Objectifs sur ordinateur : la liste, et à droite l'objectif choisi s'il y en a un. */
const OKRBoard: React.FC<Props> = ({
  objectives, selectedId, onSelect, query, unfiltered, showPro, completedObjectives, onCreate, completedRef, ...actions
}) => {
  const { t } = useT('okr');
  const [showCompleted, setShowCompleted] = useState(false);
  const selected = [...objectives, ...completedObjectives].find((o) => o.id === selectedId);
  // Sans objectif choisi, la liste occupe toute la largeur ; sans aucun objectif, le panneau dit pourquoi.
  const panel = Boolean(selected) || objectives.length === 0;
  // Une seule ligne archivable élargit la colonne d'actions de tous les groupes : ils restent alignés.
  const reserveArchive = objectives.some((o) => canArchive(o));
  const rows = (list: Objective[]) => (
    <OKRList wide={!panel}>
      {list.map((o) => (
        <li key={o.id}>
          <ObjectiveItem objective={o} selected={o.id === selected?.id} wide={!panel} onSelect={onSelect}
            reserveArchive={reserveArchive}
            action={<>
              <ArchiveButton objective={o} className="min-h-9" />
              <ObjectiveMenu objective={o} onEdit={actions.onEdit} onDelete={actions.onDelete} />
            </>} />
        </li>
      ))}
    </OKRList>
  );

  return (
    <div className={`grid gap-5 ${panel ? 'grid-cols-[230px_minmax(0,1fr)] xl:grid-cols-[290px_minmax(0,1fr)]' : 'grid-cols-1'}`}>
      <nav
        aria-label={t('page.titleShort')}
        {...(panel ? {} : FIRST_CARD)}
        className="flex flex-col gap-5"
      >
        {objectives.length > 0 && (
          <OKRGroup aria-label={t('pro.personalSectionTitle')}>
            <h2 className={OKR_GROUP_TITLE}>{t('pro.personalSectionTitle')}</h2>
            {rows(objectives)}
          </OKRGroup>
        )}
        {showPro && <Suspense fallback={null}><ProOKRList query={query} wide={!panel} reserveArchive={reserveArchive} /></Suspense>}
        <OKRGroup aria-label={t('page.completedOkrs')}>
          {/* Replié par défaut : seul le titre reste, il déplie la liste. */}
          <button
            ref={completedRef}
            type="button"
            onClick={() => setShowCompleted((open) => !open)}
            aria-expanded={showCompleted}
            className="flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-left text-label text-[rgb(var(--color-text-muted))] transition-colors hover:bg-[rgb(var(--color-hover))]"
          >
            <span className="flex-1">{t('page.completedOkrs')}</span>
            {completedObjectives.length > 0 && <span className="tabular-nums">{completedObjectives.length}</span>}
            <ChevronRight size={16} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${showCompleted ? 'rotate-90' : ''}`} />
          </button>
          {showCompleted && (completedObjectives.length > 0
            ? <div className="mt-1">{rows(completedObjectives)}</div>
            : <p className="px-3 pb-2 pt-1 text-sm text-[rgb(var(--color-text-secondary))]">{t('completed.empty')}</p>)}
        </OKRGroup>
      </nav>

      {panel && <section
        aria-label={selected?.title ?? t('page.titleShort')}
        {...FIRST_CARD}
        className={`${GROUP} min-w-0 px-7 py-6`}
      >
        {selected ? (
          <OKRDetail key={selected.id} objective={selected} {...actions} />
        ) : (
          <div className="flex h-full min-h-60 flex-col items-center justify-center text-center">
            <h2 className="text-lg font-medium text-[rgb(var(--color-text-primary))]">
              {t(unfiltered ? 'page.empty.allTitle' : 'board.noMatch')}
            </h2>
            <p className="mt-1 max-w-md text-sm text-[rgb(var(--color-text-secondary))]">{t(unfiltered ? 'page.empty.noneDescription' : 'board.noMatchHint')}</p>
            {unfiltered && (
              <button type="button" onClick={onCreate} className="mt-5 min-h-11 rounded-lg bg-[rgb(var(--color-accent-solid))] px-4 text-sm font-semibold text-[rgb(var(--color-accent-solid-foreground))] transition-colors hover:bg-[rgb(var(--color-accent-solid-hover))]">
                {t('page.createOkr')}
              </button>
            )}
          </div>
        )}
      </section>}
    </div>
  );
};

export default OKRBoard;
