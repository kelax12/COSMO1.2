import React, { Suspense } from 'react';
import { ChevronRight } from 'lucide-react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useT } from '@/i18n/useT';
import type { Objective } from './okr-page-logic';
import OKRPanel, { type OKRPanelActions } from './OKRPanel';

const ProOKRList = lazyWithRetry(() => import('./ProOKRList'), ['okr', 'org']);

interface Props extends OKRPanelActions {
  objectives: Objective[];
  /** Objectifs dépliés : plusieurs à la fois, pour que rien ne bouge sous le curseur. */
  openIds: readonly string[];
  onToggle: (id: string) => void;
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

/** Page Objectifs sur ordinateur : un grand panneau par objectif, déplié au clic. */
const OKRBoard: React.FC<Props> = ({
  objectives, openIds, onToggle, query, unfiltered, showPro, completedCount, onOpenCompleted, onCreate, completedRef, ...actions
}) => {
  const { t } = useT('okr');
  return (
    <div>
      {objectives.length > 0 ? (
        <ul aria-label={t('page.titleShort')} className="space-y-4">
          {objectives.map((o, index) => (
            <li
              key={o.id}
              data-tutorial-id={index === 0 ? 'okr-first-card' : undefined}
              data-guide-id={index === 0 ? 'perso-okr-first-card' : undefined}
            >
              <OKRPanel objective={o} open={openIds.includes(o.id)} onToggle={onToggle} {...actions} />
            </li>
          ))}
        </ul>
      ) : (
        <div
          data-tutorial-id="okr-first-card"
          data-guide-id="perso-okr-first-card"
          className="flex min-h-60 flex-col items-center justify-center rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-8 text-center"
        >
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
      {showPro && <Suspense fallback={null}><ProOKRList query={query} /></Suspense>}
      <button
        ref={completedRef}
        type="button"
        onClick={onOpenCompleted}
        className="-ml-3 mt-6 flex min-h-11 items-center gap-2 rounded-lg px-3 text-left text-sm text-[rgb(var(--color-text-secondary))] transition-colors hover:bg-[rgb(var(--color-hover))]"
      >
        <span>{t('page.completedOkrs')}</span>
        {completedCount > 0 && <span className="tabular-nums">{completedCount}</span>}
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
};

export default OKRBoard;
