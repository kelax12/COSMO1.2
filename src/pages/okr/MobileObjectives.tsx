import React, { useEffect, useRef, useState } from 'react';
import { CalendarPlus, Check, Gauge, ListPlus, Minus, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { BottomSheet, ProgressTrack, TouchTarget, haptic, prefersReducedMotion } from '@/components/mobile';
import { useTasks } from '@/modules/tasks';
import type { KeyResult } from '@/modules/okrs';
import { formatDurationMinutes } from '@/lib/duration';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import ArchiveButton from './ArchiveButton';
import { getProgress, type Objective } from './okr-page-logic';

type UpdateKr = (objectiveId: string, keyResultId: string, newValue: number, step?: number) => void;

interface Props {
  objectives: Objective[];
  categoryOf: (id: string) => { name: string; color: string } | undefined;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onKrTask: (kr: KeyResult, objective: Objective) => void;
  onKrEvent: (kr: KeyResult, objective: Objective) => void;
  onKrValue: UpdateKr;
  /** Sous les objectifs, dans la même feuille : ceux de l'entreprise. */
  children?: React.ReactNode;
}

const STEP = 'flex h-11 w-12 items-center justify-center active:opacity-60 disabled:opacity-35';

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
    <li className="flex items-center gap-2 border-t border-[rgb(var(--color-border-muted))] py-1.5 first:border-t-0">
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
        <span className="flex shrink-0 rounded-full bg-[rgb(var(--color-chip-page))]">
          <button type="button" className={STEP} disabled={kr.currentValue <= 0} aria-label={t('card.decrease', { title: kr.title })} onClick={() => onValue(Math.max(0, kr.currentValue - 1), -1)}>
            <Minus size={18} aria-hidden="true" />
          </button>
          <button type="button" className={`${STEP} rounded-full bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]`} aria-label={t('card.increase', { title: kr.title })} onClick={() => { haptic(10); onValue(kr.currentValue + 1, 1); }}>
            <Plus size={18} aria-hidden="true" />
          </button>
        </span>
      )}
    </li>
  );
};

/** Un objectif en attente : une dalle dont le fond dit l'avancement. La toucher le met en tête. */
const ObjectiveSlab: React.FC<{ objective: Objective; onPick: () => void }> = ({ objective, onPick }) => {
  const { t } = useT('okr');
  const progress = getProgress(objective.keyResults);
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        className="relative flex min-h-[72px] w-full items-center gap-3 overflow-hidden rounded-[22px] bg-[rgb(var(--color-chip-page))] px-[18px] py-2.5 text-left"
      >
        <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-[rgb(var(--color-accent-solid)/0.28)] transition-[width] duration-500" style={{ width: `${progress}%` }} />
        <span className="relative min-w-0 flex-1">
          <span className="block text-body font-medium leading-snug line-clamp-2">{objective.title}</span>
          <span className="block text-label">{t('card.endsOn', { date: formatDate(new Date(objective.endDate), { day: 'numeric', month: 'short' }) })}</span>
        </span>
        <span className="relative shrink-0 font-hero text-title font-bold tabular-nums">{progress} %</span>
      </button>
    </li>
  );
};

/**
 * Les objectifs sur téléphone (maquette 396) : le premier occupe la tête de
 * page, avancement en grand, ses résultats clés dessous, puis les autres en dalles.
 */
const FeaturedObjective: React.FC<Props & { objective: Objective; onFeature: (id: string) => void }> = ({
  objectives, categoryOf, objective, onFeature, onEdit, onDelete, onKrTask, onKrEvent, onKrValue, children,
}) => {
  const { t } = useT('okr');
  const [menuOpen, setMenuOpen] = useState(false);
  const [krSheet, setKrSheet] = useState<KeyResult | null>(null);
  const { data: tasks = [] } = useTasks();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const picked = useRef(false);

  // La dalle touchée part en tête : la page remonte et le focus la suit.
  useEffect(() => {
    if (!picked.current) return;
    picked.current = false;
    titleRef.current?.focus({ preventScroll: true });
    titleRef.current?.closest('main')?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [objective.id]);

  const progress = getProgress(objective.keyResults);
  const end = new Date(objective.endDate);
  const doneMinutes = objective.keyResults.reduce((sum, kr) => sum + Math.round(kr.currentValue * kr.estimatedTime), 0);
  const totalMinutes = objective.keyResults.reduce((sum, kr) => sum + Math.round(kr.targetValue * kr.estimatedTime), 0);
  const others = objectives.filter((item) => item.id !== objective.id);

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
    <>
      <section className="m-on-tone pb-6 pt-1" data-tutorial-id="okr-first-card">
        <p className="m-figure tabular-nums">{progress}<span className="text-[0.42em] tracking-normal"> %</span></p>
        <ProgressTrack value={progress} color="rgb(var(--color-text-primary))" className="mt-4 h-2 bg-[rgb(var(--color-text-primary)/0.25)]" />
        <div className="mt-4 flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <h2 ref={titleRef} tabIndex={-1} className="m-headline-sm line-clamp-3 focus:outline-none">{objective.title}</h2>
            <p className="mt-1.5 text-body font-medium">
              {categoryOf(objective.category)?.name ?? t('card.uncategorized')}
              {' · '}
              {t('card.endsOn', { date: formatDate(end, { day: 'numeric', month: 'long' }) })}
            </p>
          </div>
          <TouchTarget aria-label={t('card.objectiveActions')} aria-haspopup="dialog" onClick={() => setMenuOpen(true)} className="-mb-2.5 -mr-2.5">
            <MoreHorizontal size={22} aria-hidden="true" />
          </TouchTarget>
        </div>
      </section>

      <div className="m-sheet">
        <ul>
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
        <div className="flex justify-end pt-1 empty:hidden">
          <ArchiveButton objective={objective} className="min-h-touch" />
        </div>
        {totalMinutes > 0 && (
          <p className="flex min-h-touch items-center gap-2 border-t border-[rgb(var(--color-border-muted))] text-label text-[rgb(var(--color-text-muted))]">
            <span className="flex-1">{t('card.timeSpent')}</span>
            <span className="font-semibold text-[rgb(var(--color-text-primary))]">
              {t('card.valueOf', { value: formatDurationMinutes(doneMinutes), target: formatDurationMinutes(totalMinutes) })}
            </span>
          </p>
        )}
        {others.length > 0 && (
          <ul className="mt-3 space-y-2.5">
            {others.map((item) => (
              <ObjectiveSlab key={item.id} objective={item} onPick={() => { picked.current = true; onFeature(item.id); }} />
            ))}
          </ul>
        )}
        {/* `empty:` : sans objectif d'entreprise, pas d'espace en trop. */}
        <div className="pt-6 empty:hidden">{children}</div>
      </div>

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
    </>
  );
};

/** Sans objectif à mettre en tête (vide, filtré, chargement) : ce que la page y ajoute, seul. */
const MobileObjectives: React.FC<Props & { featured?: Objective; onFeature: (id: string) => void }> = ({ featured, children, ...props }) => (
  featured ? <FeaturedObjective objective={featured} {...props}>{children}</FeaturedObjective> : <>{children}</>
);

export default MobileObjectives;
