import { format, parseISO } from 'date-fns';
import {
  CalendarDays, Check, CircleCheckBig, ExternalLink,
} from 'lucide-react';
import type { CalendarEvent } from '@/modules/events';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { getDateLocale } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import type { WidgetSize } from './apercu-widgets';
import { ItemAction, WidgetEmpty, WidgetShell } from './WidgetShell';
import { TONE_BADGE, TONE_TEXT, usePager, lateDays, type WidgetTone } from './widget-shell.helpers';
import { deadlineKind, type DeadlineKind } from './apercu-new-widgets.helpers';
import { deadlineDayKey } from '@/lib/deadline';
import CheckDot from '@/components/mobile/CheckDot';
import { useIsMobile } from '@/lib/hooks/use-mobile';

/**
 * Formats petit et moyen des widgets « d'action » de l'Aperçu : chiffres
 * clés, mes tâches, agenda. Le grand format reste la
 * carte complète d'avant (`MyWorkCards`).
 *
 * Petit = un élément à la fois, avec son action et ‹ 1/N ›.
 * Moyen = trois éléments par page, chacun avec son action.
 */

type CompactSize = Exclude<WidgetSize, 'large'>;
const perPage = (size: CompactSize) => (size === 'small' ? 1 : 3);

const shortDay = (iso: string) => format(parseISO(iso), 'EEE d MMM', { locale: getDateLocale() });

/* ─────────────────────────── Chiffres clés ─────────────────────────── */

interface KpiTilesProps {
  waiting: number;
  overdue: number;
  open: number;
  done: number;
}

/** Quatre gros chiffres. En couleur seulement quand il y a quelque chose. */
export const KpiTiles = ({ waiting, overdue, open, done }: KpiTilesProps) => {
  const { t } = useT('orgAdmin');
  const tiles: { value: number; label: string; tone: WidgetTone }[] = [
    { value: waiting, label: t('apercu.widgets.c.kpiWaiting'), tone: waiting > 0 ? 'warning' : 'neutral' },
    { value: overdue, label: t('apercu.widgets.c.kpiOverdue'), tone: overdue > 0 ? 'danger' : 'neutral' },
    { value: open, label: t('apercu.widgets.c.kpiOpen'), tone: 'neutral' },
    { value: done, label: t('apercu.widgets.c.kpiDone'), tone: done > 0 ? 'success' : 'neutral' },
  ];
  return (
    <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      {tiles.map(({ value, label, tone }) => (
        <li key={label} className={`rounded-xl px-3 py-2.5 ${tone === 'neutral' ? 'bg-[rgb(var(--color-hover))]' : TONE_BADGE[tone]}`}>
          <span className={`block text-3xl font-bold leading-none tabular-nums ${TONE_TEXT[tone]}`}>{value}</span>
          <span className="mt-1 block text-xs font-medium text-[rgb(var(--color-text-secondary))]">{label}</span>
        </li>
      ))}
    </ul>
  );
};

export const KpiCompact = (props: KpiTilesProps & { nextDeadline: TeamTask | null; onOpenTask: (task: TeamTask) => void }) => {
  const { t } = useT('orgAdmin');
  const { nextDeadline, onOpenTask } = props;
  return (
    <WidgetShell
      icon={CircleCheckBig}
      title={t('apercu.widgets.names.kpi')}
      actions={nextDeadline ? (
        <ItemAction icon={ExternalLink} label={t('apercu.widgets.c.openNext')} onClick={() => onOpenTask(nextDeadline)} />
      ) : undefined}
    >
      <KpiTiles {...props} />
      {nextDeadline?.deadline && (
        <p className="mt-3 text-sm text-[rgb(var(--color-text-secondary))] truncate">
          {t('apercu.widgets.c.next', { date: shortDay(nextDeadline.deadline), name: nextDeadline.name })}
        </p>
      )}
    </WidgetShell>
  );
};

/* ─────────────────────────── Mes tâches ─────────────────────────────── */

interface TasksCompactProps {
  size: WidgetSize;
  open: TeamTask[];
  projectById: Map<string, TeamProject>;
  onToggle: (task: TeamTask) => void;
  onOpenTask: (task: TeamTask) => void;
  onSeeAll: () => void;
}

const TASKS_PER_PAGE: Record<WidgetSize, number> = { small: 1, medium: 3, large: 8 };
const DEADLINE_TONE: Record<DeadlineKind, WidgetTone> = {
  past: 'danger', yesterday: 'danger', today: 'warning', tomorrow: 'accent', later: 'neutral',
};

/** Pastille d'échéance : hier, aujourd'hui, demain, sinon « 24 octobre ». */
const DeadlinePill = ({ deadline }: { deadline?: string }) => {
  const { t } = useT('orgAdmin');
  const kind = deadlineKind(deadline);
  if (!kind || !deadline) return null;
  const label = kind === 'yesterday' ? t('apercu.widgets.c.yesterday')
    : kind === 'today' ? t('apercu.widgets.c.today')
      : kind === 'tomorrow' ? t('apercu.widgets.c.tomorrow')
        : format(parseISO(deadlineDayKey(deadline)), 'd MMMM', { locale: getDateLocale() });
  return (
    <span className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${TONE_BADGE[DEADLINE_TONE[kind]]}`}>
      {label}
    </span>
  );
};

/**
 * Mes tâches (refait) : une pastille d'échéance par tâche.
 * Moyen et grand partagent la même liste (le grand en montre plus), sans case
 * à cocher : la ligne ouvre la tâche. Le petit garde « Terminer » sur place.
 */
export const TasksCompact = ({ size, open, projectById, onToggle, onOpenTask, onSeeAll }: TasksCompactProps) => {
  const { t } = useT('orgAdmin');
  const per = TASKS_PER_PAGE[size];
  const pager = usePager(open, per);
  const overdue = open.filter((task) => lateDays(task.deadline) > 0).length;
  const range = size === 'small'
    ? undefined
    : `${pager.page * per + 1}-${Math.min(open.length, pager.page * per + per)} / ${open.length}`;

  const isMobile = useIsMobile();

  return (
    <WidgetShell
      icon={CircleCheckBig}
      title={t('apercu.widgets.names.tasks')}
      count={open.length}
      countTone={overdue > 0 ? 'danger' : 'neutral'}
      pager={pager}
      pagerLabel={range}
      onSeeAll={onSeeAll}
    >
      {open.length === 0 ? <WidgetEmpty>{t('apercu.widgets.c.noTasks')}</WidgetEmpty> : (
        <ul className={size === 'small' ? '' : 'divide-y divide-[rgb(var(--color-border))]'}>
          {pager.slice.map((task) => {
            const project = projectById.get(task.projectId);
            return (
              <li key={task.id} className={`flex items-center gap-2.5 min-w-0 ${size === 'small' ? '' : 'py-1 first:pt-0'}`}>
                {/* Case à cocher devant chaque tâche, dans tous les formats :
                    elle termine la tâche ; la ligne, elle, l'ouvre. */}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={false}
                  aria-label={t('apercu.widgets.c.doneTask', { name: task.name })}
                  onClick={() => onToggle(task)}
                  className="group shrink-0 w-6 h-6 max-md:-ml-2.5 max-md:-mr-1.5 rounded-md md:border-2 border-[rgb(var(--color-border-strong))] flex items-center justify-center hover:border-emerald-500 md:hover:bg-emerald-500/10 transition-colors"
                >
                  {isMobile ? <CheckDot checked={false} /> : (
                  <Check size={14} strokeWidth={3} className="text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTask(task)}
                  className="flex-1 min-w-0 flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2.5 text-left rounded-lg hover:bg-[rgb(var(--color-hover))] px-1.5 py-1.5"
                >
                  <span className="w-full sm:w-auto sm:flex-1 min-w-0">
                    <span className="line-clamp-2 sm:line-clamp-1 break-words text-sm max-md:text-body font-semibold max-md:font-medium text-[rgb(var(--color-text-primary))]">{task.name}</span>
                    {project && <span className="block truncate text-xs text-[rgb(var(--color-text-muted))]">{project.name}</span>}
                  </span>
                  <DeadlinePill deadline={task.deadline} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetShell>
  );
};

/* ─────────────────────────── Agenda ─────────────────────────────────── */

export const AgendaCompact = ({ size, events, onSeeAll }: { size: CompactSize; events: CalendarEvent[]; onSeeAll: () => void }) => {
  const { t } = useT('orgAdmin');
  const pager = usePager(events, perPage(size));
  return (
    <WidgetShell icon={CalendarDays} title={t('apercu.widgets.names.agenda')} count={events.length} pager={pager} onSeeAll={onSeeAll}>
      {events.length === 0 ? <WidgetEmpty>{t('apercu.widgets.c.noEvents')}</WidgetEmpty> : (
        <ul className="space-y-2.5">
          {pager.slice.map((e) => {
            const start = parseISO(e.start);
            return (
              <li key={`${e.id}-${e.start}`} className="flex items-center gap-3 min-w-0">
                <span className="w-1 self-stretch rounded-full shrink-0" style={{ backgroundColor: e.color || 'rgb(var(--color-accent))' }} aria-hidden="true" />
                <span className="shrink-0 text-center">
                  <span className={`block font-bold tabular-nums text-[rgb(var(--color-text-primary))] ${size === 'small' ? 'text-2xl' : 'text-base'}`}>
                    {format(start, 'HH:mm', { locale: getDateLocale() })}
                  </span>
                  <span className="block text-xs text-[rgb(var(--color-text-muted))]">{format(start, 'EEE d', { locale: getDateLocale() })}</span>
                </span>
                <span className="min-w-0 truncate text-sm text-[rgb(var(--color-text-primary))]">{e.title}</span>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetShell>
  );
};
