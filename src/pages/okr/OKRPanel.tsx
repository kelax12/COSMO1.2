import React from 'react';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { recalcProgress, type KeyResult } from '@/modules/okrs';
import { useKRCompletions } from '@/modules/kr-completions';
import { useIsDemo } from '@/lib/app-mode.store';
import { daysUntilDeadline } from '@/lib/deadline';
import { formatDate, formatNumber } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import type { Objective } from './okr-page-logic';
import { elapsedRatio, krRatio, objectivePace, progressCurve } from './okr-board-logic';
import OKRKeyResultRow from './OKRKeyResultRow';
import OKRPanelFrame from './OKRPanelFrame';
import OKRProgressCurve from './OKRProgressCurve';

export interface OKRPanelActions {
  onEdit: (objectiveId: string) => void;
  onDelete: (objectiveId: string) => void;
  onKrValue: (objectiveId: string, krId: string, value: number) => void;
  onAddToAgenda: (kr: KeyResult, objective: Objective) => void;
  onAddToTodo: (kr: KeyResult, objective: Objective) => void;
}

const ICON_BUTTON = 'flex size-9 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] transition-colors hover:bg-[rgb(var(--color-hover))] hover:text-[rgb(var(--color-text-primary))]';

const LATE = 'text-red-700 dark:text-red-400';
const PACE_COLOR = {
  overdue: LATE,
  late: LATE,
  ahead: 'text-emerald-700 dark:text-emerald-400',
  onTrack: 'text-[rgb(var(--color-text-secondary))]',
};

const Pace = ({ objective }: { objective: Objective }) => {
  const { t, tp } = useT('okr');
  const pace = objectivePace(objective);
  const date = formatDate(new Date(objective.endDate), { day: 'numeric', month: 'long' });
  return (
    <p className={PACE_COLOR[pace.kind]}>
      {pace.kind === 'overdue' && t('board.overdue')}
      {pace.kind === 'late' && tp('board.late', pace.count)}
      {pace.kind === 'ahead' && t('board.ahead', { date })}
      {pace.kind === 'onTrack' && t('board.onTrack', { date })}
    </p>
  );
};

/** Panneau fermé : chaque résultat clé en une barre et son nom. */
const KeyResultSummary = ({ keyResults }: { keyResults: KeyResult[] }) => (
  <ul className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-6 gap-y-5">
    {keyResults.map((kr) => (
      <li key={kr.id} className="text-sm text-[rgb(var(--color-text-secondary))]">
        <div className="mb-2 h-1.5 overflow-hidden rounded-[3px] bg-[rgb(var(--color-accent)/0.16)]" aria-hidden="true">
          <div className="h-full rounded-[3px] bg-[rgb(var(--color-accent-solid))]" style={{ width: `${krRatio(kr) * 100}%` }} />
        </div>
        <span className="break-words">{kr.title}</span>
        <span className="sr-only"> {formatNumber(krRatio(kr), { style: 'percent', maximumFractionDigits: 0 })}</span>
      </li>
    ))}
  </ul>
);

/** Panneau ouvert : la courbe face au temps, puis les résultats clés à remplir. */
const PanelDetail = ({ objective, onKrValue, onAddToAgenda, onAddToTodo }: { objective: Objective } & OKRPanelActions) => {
  const { t, tp } = useT('okr');
  const isDemo = useIsDemo();
  const { data: journal } = useKRCompletions();
  const elapsed = elapsedRatio(objective);
  const daysLeft = daysUntilDeadline(objective.endDate);
  const timing = [
    elapsed !== null && t('board.elapsed', { percent: formatNumber(elapsed, { style: 'percent', maximumFractionDigits: 0 }) }),
    daysLeft > 0 && tp('board.daysLeft', daysLeft),
    daysLeft === 0 && t('board.lastDay'),
    daysLeft < 0 && tp('board.daysOver', -daysLeft),
  ].filter(Boolean).join(', ');

  return (
    <>
      <div className="mt-4 flex items-start justify-between gap-6 text-sm text-[rgb(var(--color-text-secondary))]">
        <p className="min-w-0 max-w-prose whitespace-pre-line break-words">{objective.description}</p>
        <p className="shrink-0">{timing}</p>
      </div>
      <OKRProgressCurve
        objective={objective}
        points={journal ? progressCurve(objective, journal, { spreadUnrecorded: isDemo }) : []}
      />
      <h3 className="mt-6 border-t border-[rgb(var(--color-border))] pt-5 text-body font-medium text-[rgb(var(--color-text-primary))]">
        {t('card.keyResults')}
      </h3>
      <ul className="mt-1">
        {objective.keyResults.map((kr) => (
          <OKRKeyResultRow
            key={kr.id}
            kr={kr}
            onValue={(value) => onKrValue(objective.id, kr.id, value)}
            onAddToAgenda={() => onAddToAgenda(kr, objective)}
            onAddToTodo={() => onAddToTodo(kr, objective)}
          />
        ))}
      </ul>
    </>
  );
};

interface Props extends OKRPanelActions {
  objective: Objective;
  open: boolean;
  onToggle: (id: string) => void;
}

/** Un objectif personnel : grand panneau qui se déplie sur place. */
const OKRPanel: React.FC<Props> = ({ objective, open, onToggle, ...actions }) => {
  const { t } = useT('okr');
  return (
    <OKRPanelFrame
      title={objective.title}
      heading="h2"
      status={<Pace objective={objective} />}
      progress={recalcProgress(objective.keyResults).progress}
      open={open}
      onToggle={() => onToggle(objective.id)}
      actions={open && (
        <>
          <button type="button" onClick={() => actions.onEdit(objective.id)} aria-label={t('card.editObjective')} className={ICON_BUTTON}>
            <Pencil size={17} aria-hidden="true" />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={t('card.objectiveActions')} className={ICON_BUTTON}>
              <MoreHorizontal size={18} aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => actions.onDelete(objective.id)} className="text-[rgb(var(--color-error))]">
                <Trash2 size={16} aria-hidden="true" />{t('card.deleteObjective')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    >
      {open ? <PanelDetail objective={objective} {...actions} /> : <KeyResultSummary keyResults={objective.keyResults} />}
    </OKRPanelFrame>
  );
};

export default OKRPanel;
