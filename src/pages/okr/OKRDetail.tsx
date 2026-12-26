import React from 'react';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { recalcProgress, type KeyResult } from '@/modules/okrs';
import { useKRCompletions } from '@/modules/kr-completions';
import { useIsDemo } from '@/lib/app-mode.store';
import { daysUntilDeadline } from '@/lib/deadline';
import { formatNumber } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import type { Objective } from './okr-page-logic';
import { elapsedRatio, progressCurve } from './okr-board-logic';
import ArchiveButton from './ArchiveButton';
import OKRKeyResultRow from './OKRKeyResultRow';
import OKRProgressCurve from './OKRProgressCurve';

export interface OKRDetailActions {
  onEdit: (objectiveId: string) => void;
  onDelete: (objectiveId: string) => void;
  onArchive: (objectiveId: string, archived: boolean) => void;
  onKrValue: (objectiveId: string, krId: string, value: number) => void;
  onAddToAgenda: (kr: KeyResult, objective: Objective) => void;
  onAddToTodo: (kr: KeyResult, objective: Objective) => void;
}

const ICON_BUTTON = 'flex size-9 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] transition-colors hover:bg-[rgb(var(--color-hover))] hover:text-[rgb(var(--color-text-primary))]';

/** Le détail de l'objectif choisi : où j'en suis, face au temps, et ses résultats clés. */
const OKRDetail: React.FC<{ objective: Objective } & OKRDetailActions> = ({
  objective, onEdit, onDelete, onArchive, onKrValue, onAddToAgenda, onAddToTodo,
}) => {
  const { t, tp } = useT('okr');
  const isDemo = useIsDemo();
  const { data: journal } = useKRCompletions();
  const percent = (ratio: number) => formatNumber(ratio, { style: 'percent', maximumFractionDigits: 0 });

  const elapsed = elapsedRatio(objective);
  const daysLeft = daysUntilDeadline(objective.endDate);
  const timing = [
    elapsed !== null && t('board.elapsed', { percent: percent(elapsed) }),
    daysLeft > 0 && tp('board.daysLeft', daysLeft),
    daysLeft === 0 && t('board.lastDay'),
    daysLeft < 0 && tp('board.daysOver', -daysLeft),
  ].filter(Boolean).join(', ');

  return (
    <>
      <div className="flex items-start gap-3">
        <h2 className="min-w-0 flex-1 break-words text-title font-medium text-[rgb(var(--color-text-primary))]">
          {objective.title}
        </h2>
        <div className="-mr-2 -mt-1 flex shrink-0">
          <button type="button" onClick={() => onEdit(objective.id)} aria-label={t('card.editObjective')} className={ICON_BUTTON}>
            <Pencil size={17} aria-hidden="true" />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={t('card.objectiveActions')} className={ICON_BUTTON}>
              <MoreHorizontal size={18} aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onDelete(objective.id)} className="text-[rgb(var(--color-error))]">
                <Trash2 size={16} aria-hidden="true" />{t('card.deleteObjective')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {objective.description && (
        <p className="mt-1.5 max-w-prose whitespace-pre-line break-words text-sm text-[rgb(var(--color-text-secondary))]">{objective.description}</p>
      )}

      <p className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-4xl font-medium leading-none tabular-nums text-[rgb(var(--color-text-primary))]">
          {percent(recalcProgress(objective.keyResults).progress / 100)}
        </span>
        <span className="text-sm text-[rgb(var(--color-text-secondary))]">{timing}</span>
      </p>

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
      <div className="mt-4 flex justify-end empty:hidden">
        <ArchiveButton objective={objective} onArchive={onArchive} restorable className="min-h-9" />
      </div>
    </>
  );
};

export default OKRDetail;
