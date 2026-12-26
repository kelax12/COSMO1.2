import React, { useState } from 'react';
import { CalendarPlus, Check, Gauge, ListPlus, Minus, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { BottomSheet, ProgressTrack, TouchTarget } from '@/components/mobile';
import { useTasks } from '@/modules/tasks';
import type { KeyResult } from '@/modules/okrs';
import { NO_CATEGORY_COLOR } from '@/lib/category-colors';
import { formatDurationMinutes } from '@/lib/duration';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import ArchiveButton from './ArchiveButton';
import { getProgress, type Objective } from './okr-page-logic';

type UpdateKr = (objectiveId: string, keyResultId: string, newValue: number, step?: number) => void;

interface Props {
  objective: Objective;
  category?: { name: string; color: string };
  resolveColor: (color: string) => string;
  /** Première carte : ouverte d'emblée, c'est elle qui montre qu'une carte se déplie. */
  first: boolean;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onArchive: (id: string, archived: boolean) => void;
  onKrTask: (kr: KeyResult, objective: Objective) => void;
  onKrEvent: (kr: KeyResult, objective: Objective) => void;
  onKrValue: UpdateKr;
}

const STEP = 'flex h-11 w-12 items-center justify-center text-[rgb(var(--color-text-primary))] active:opacity-60 disabled:opacity-35';

/** De 0 à la cible (1 000 crans au plus), et toujours la valeur en cours, même décimale. */
const wheelValues = (kr: KeyResult) => [...new Set([
  ...Array.from({ length: Math.min(Math.ceil(Math.max(kr.targetValue, kr.currentValue)), 1000) + 1 }, (_, n) => n),
  kr.currentValue,
])].sort((a, b) => a - b);

const KeyResultRow: React.FC<{
  kr: KeyResult;
  linkedTasks: number;
  onOpen: () => void;
  onValue: (value: number, step?: number) => void;
}> = ({ kr, linkedTasks, onOpen, onValue }) => {
  const { t, tp } = useT('okr');
  return (
    <li className="flex items-center gap-2 border-t border-[rgb(var(--color-border-muted))] py-1.5">
      <button type="button" onClick={onOpen} aria-haspopup="dialog" className="flex min-h-[52px] min-w-0 flex-1 flex-col justify-center text-left">
        <span className="text-body font-medium leading-snug text-[rgb(var(--color-text-primary))] line-clamp-2">{kr.title}</span>
        <span className="mt-0.5 text-label tabular-nums text-[rgb(var(--color-text-muted))]">
          {t('card.valueOf', { value: kr.currentValue, target: kr.targetValue })}
          {linkedTasks > 0 && ` · ${tp('card.tasksCount', linkedTasks)}`}
        </span>
      </button>
      {kr.completed ? (
        <span className="flex shrink-0 items-center gap-1 text-label font-semibold text-[rgb(var(--color-accent))]">
          <Check size={18} strokeWidth={2.5} aria-hidden="true" />{t('card.reached')}
        </span>
      ) : (
        <span className="flex shrink-0 overflow-hidden rounded-[12px] bg-[rgb(var(--color-chip-bg))]">
          <button type="button" className={STEP} disabled={kr.currentValue <= 0} aria-label={t('card.decrease', { title: kr.title })} onClick={() => onValue(Math.max(0, kr.currentValue - 1), -1)}>
            <Minus size={18} aria-hidden="true" />
          </button>
          <button type="button" className={STEP} aria-label={t('card.increase', { title: kr.title })} onClick={() => onValue(kr.currentValue + 1, 1)}>
            <Plus size={18} aria-hidden="true" />
          </button>
        </span>
      )}
    </li>
  );
};

/** Un objectif sur téléphone : son avancement en grand, ses résultats clés au dépli. */
const MobileObjectiveCard: React.FC<Props> = ({
  objective, category, resolveColor, first, onEdit, onDelete, onArchive, onKrTask, onKrEvent, onKrValue,
}) => {
  const { t } = useT('okr');
  const [expanded, setExpanded] = useState(first);
  const [menuOpen, setMenuOpen] = useState(false);
  const [krSheet, setKrSheet] = useState<KeyResult | null>(null);
  const { data: tasks = [] } = useTasks();
  const progress = getProgress(objective.keyResults);
  const end = new Date(objective.endDate);
  const late = end.toLocaleDateString('en-CA') < new Date().toLocaleDateString('en-CA');
  const doneMinutes = objective.keyResults.reduce((sum, kr) => sum + Math.round(kr.currentValue * kr.estimatedTime), 0);
  const totalMinutes = objective.keyResults.reduce((sum, kr) => sum + Math.round(kr.targetValue * kr.estimatedTime), 0);
  const panelId = `objective-${objective.id}`;

  const sheetRow = (label: string, Icon: React.ElementType, onPick: () => void, danger = false) => (
    <button
      type="button"
      onClick={onPick}
      className={`flex min-h-[52px] w-full items-center gap-4 px-gutter text-left text-body active:bg-[rgb(var(--color-hover))] ${
        danger ? 'text-[rgb(var(--color-danger-text))]' : 'text-[rgb(var(--color-text-primary))]'
      }`}
    >
      <Icon size={20} strokeWidth={1.75} aria-hidden="true" className={danger ? '' : 'text-[rgb(var(--color-text-secondary))]'} />
      {label}
    </button>
  );

  return (
    <article className="rounded-card bg-[rgb(var(--color-surface))] p-4" data-tutorial-id={first ? 'okr-first-card' : undefined}>
      {/* Toute la tête déplie la carte : la cible du bouton du titre la recouvre. */}
      <div className="relative">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-headline font-semibold text-[rgb(var(--color-text-primary))]">
              <button
                type="button"
                onClick={() => setExpanded((open) => !open)}
                aria-expanded={expanded}
                aria-controls={expanded ? panelId : undefined}
                className="w-full text-left line-clamp-2 after:absolute after:-inset-2 after:rounded-row"
              >
                {objective.title}
              </button>
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-label text-[rgb(var(--color-text-muted))]">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: category ? resolveColor(category.color) : NO_CATEGORY_COLOR }} />
              <span className="truncate">{category?.name ?? t('card.uncategorized')}</span>
              <span aria-hidden="true">·</span>
              <span className={`shrink-0 ${late ? 'text-[rgb(var(--color-danger-text))]' : ''}`}>
                {t('card.endsOn', { date: formatDate(end, { day: 'numeric', month: 'short' }) })}
              </span>
            </p>
          </div>
          <p className="shrink-0 text-display font-bold leading-none tabular-nums tracking-[-0.035em] text-[rgb(var(--color-text-primary))]">
            {progress}<span className="text-label font-semibold tracking-normal"> %</span>
          </p>
        </div>
        <ProgressTrack value={progress} className="mt-4" />
      </div>

      {expanded && (
        <div id={panelId} className="-mb-2.5 mt-2.5">
          <ul className="[&>li:first-child]:border-t-0">
            {objective.keyResults.map((kr) => (
              <KeyResultRow
                key={kr.id}
                kr={kr}
                linkedTasks={tasks.filter((task) => task.krId === kr.id && !task.completed).length}
                onOpen={() => setKrSheet(kr)}
                onValue={(value, step) => onKrValue(objective.id, kr.id, value, step)}
              />
            ))}
          </ul>
          <div className="flex justify-end pb-3 pt-1 empty:hidden">
            <ArchiveButton objective={objective} onArchive={onArchive} className="min-h-touch" />
          </div>
          <div className="flex min-h-touch items-center gap-2 border-t border-[rgb(var(--color-border-muted))] text-label text-[rgb(var(--color-text-muted))]">
            {totalMinutes > 0 && (
              <>
                <span className="flex-1">{t('card.timeSpent')}</span>
                <span className="font-semibold text-[rgb(var(--color-text-primary))]">
                  {t('card.valueOf', { value: formatDurationMinutes(doneMinutes), target: formatDurationMinutes(totalMinutes) })}
                </span>
              </>
            )}
            <TouchTarget aria-label={t('card.objectiveActions')} aria-haspopup="dialog" onClick={() => setMenuOpen(true)} className="-mr-2.5 ml-auto text-[rgb(var(--color-text-muted))]">
              <MoreHorizontal size={20} aria-hidden="true" />
            </TouchTarget>
          </div>
        </div>
      )}

      <BottomSheet open={menuOpen} onClose={() => setMenuOpen(false)} ariaLabel={t('card.objectiveActions')}>
        <p className="px-gutter pb-2 text-headline font-bold text-[rgb(var(--color-text-primary))] line-clamp-2">{objective.title}</p>
        {sheetRow(t('card.editObjective'), Pencil, () => { setMenuOpen(false); onEdit(objective.id); })}
        {sheetRow(t('card.deleteObjective'), Trash2, () => { setMenuOpen(false); onDelete(objective.id); }, true)}
      </BottomSheet>
      <BottomSheet open={!!krSheet} onClose={() => setKrSheet(null)} ariaLabel={krSheet?.title ?? t('card.keyResults')}>
        <p className="px-gutter pb-2 text-headline font-bold text-[rgb(var(--color-text-primary))] line-clamp-2">{krSheet?.title}</p>
        {/* La roue du système pose une valeur d'un coup, là où − et + vont de un en un. */}
        {krSheet && (
          <label className="flex min-h-[52px] items-center gap-4 px-gutter text-body text-[rgb(var(--color-text-primary))]">
            <Gauge size={20} strokeWidth={1.75} aria-hidden="true" className="text-[rgb(var(--color-text-secondary))]" />
            <span className="flex-1">{t('modal.progress')}</span>
            <select
              value={krSheet.currentValue}
              onChange={(e) => { onKrValue(objective.id, krSheet.id, Number(e.target.value)); setKrSheet(null); }}
              className="h-11 rounded-row bg-[rgb(var(--color-chip-bg))] px-3 text-body font-semibold tabular-nums"
            >
              {wheelValues(krSheet).map((n) => (
                <option key={n} value={n}>{t('card.valueOf', { value: n, target: krSheet.targetValue })}</option>
              ))}
            </select>
          </label>
        )}
        {sheetRow(t('card.addAsTask'), ListPlus, () => { if (krSheet) onKrTask(krSheet, objective); setKrSheet(null); })}
        {sheetRow(t('card.addAsEvent'), CalendarPlus, () => { if (krSheet) onKrEvent(krSheet, objective); setKrSheet(null); })}
      </BottomSheet>
    </article>
  );
};

export default MobileObjectiveCard;
