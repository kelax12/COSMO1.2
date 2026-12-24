import React, { Suspense } from 'react';
import { ChevronRight } from 'lucide-react';
import { recalcProgress } from '@/modules/okrs';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { formatDate, formatNumber } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import type { Objective } from './okr-page-logic';
import { objectivePace } from './okr-board-logic';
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
  /** ESSAI, à retirer une fois le design choisi : sans cadre ni fond de groupe. */
  flat: boolean;
  /** Recherche de la page, en minuscules (vide = tout). */
  query: string;
  /** Aucun filtre posé : l'absence d'objectif n'est pas une recherche sans résultat. */
  unfiltered: boolean;
  showPro: boolean;
  completedCount: number;
  onOpenCompleted: () => void;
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

const ObjectiveItem = ({ objective, selected, onSelect }: {
  objective: Objective;
  selected: boolean;
  onSelect: (id: string | null) => void;
}) => {
  const { t, tp } = useT('okr');
  const pace = objectivePace(objective);
  const date = formatDate(new Date(objective.endDate), { day: 'numeric', month: 'long' });
  return (
    <button
      type="button"
      onClick={() => onSelect(selected ? null : objective.id)}
      aria-expanded={selected}
      className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
        selected ? 'bg-[rgb(var(--color-accent)/0.1)]' : 'hover:bg-[rgb(var(--color-hover))]'
      }`}
    >
      <span className="flex items-baseline gap-2 text-body text-[rgb(var(--color-text-primary))]">
        <span className="min-w-0 flex-1 break-words">{objective.title}</span>
        <span className="shrink-0 tabular-nums">
          {formatNumber(recalcProgress(objective.keyResults).progress / 100, { style: 'percent' })}
        </span>
      </span>
      <span className={`mt-0.5 block text-label ${PACE_COLOR[pace.kind]}`}>
        {pace.kind === 'overdue' && t('board.overdue')}
        {pace.kind === 'late' && tp('board.late', pace.count)}
        {pace.kind === 'ahead' && t('board.ahead', { date })}
        {pace.kind === 'onTrack' && t('board.onTrack', { date })}
      </span>
    </button>
  );
};

/** Page Objectifs sur ordinateur : la liste, et à droite l'objectif choisi s'il y en a un. */
const OKRBoard: React.FC<Props> = ({
  objectives, selectedId, onSelect, flat, query, unfiltered, showPro, completedCount, onOpenCompleted, onCreate, completedRef, ...actions
}) => {
  const { t } = useT('okr');
  const selected = objectives.find((o) => o.id === selectedId);
  // Sans objectif choisi, la liste occupe toute la largeur ; sans aucun objectif, le panneau dit pourquoi.
  const panel = Boolean(selected) || objectives.length === 0;

  return (
    <div className={`grid ${flat ? 'gap-10' : 'gap-5'} ${panel ? 'grid-cols-[230px_minmax(0,1fr)] xl:grid-cols-[290px_minmax(0,1fr)]' : 'grid-cols-1'}`}>
      <nav
        aria-label={t('page.titleShort')}
        {...(panel ? {} : FIRST_CARD)}
        className={`flex flex-col ${flat ? '-mx-3' : `${GROUP} p-3`}`}
      >
        <ul className="space-y-0.5">
          {objectives.map((o) => (
            <li key={o.id}>
              <ObjectiveItem objective={o} selected={o.id === selected?.id} onSelect={onSelect} />
            </li>
          ))}
        </ul>
        {showPro && <Suspense fallback={null}><ProOKRList query={query} /></Suspense>}
        <button
          ref={completedRef}
          type="button"
          onClick={onOpenCompleted}
          className="mt-auto flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-[rgb(var(--color-text-secondary))] transition-colors hover:bg-[rgb(var(--color-hover))]"
        >
          <span className="flex-1">{t('page.completedOkrs')}</span>
          {completedCount > 0 && <span className="tabular-nums">{completedCount}</span>}
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </nav>

      {panel && <section
        aria-label={selected?.title ?? t('page.titleShort')}
        {...FIRST_CARD}
        className={`min-w-0 ${flat ? 'pt-2' : `${GROUP} px-7 py-6`}`}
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
