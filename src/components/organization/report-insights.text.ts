// ═══════════════════════════════════════════════════════════════════
// Rapports : les phrases de la comparaison et de « Ce qui coince ».
// Écrites UNE fois : l'écran et le PDF disent la même chose.
// ═══════════════════════════════════════════════════════════════════

import type { Translator } from '@/i18n/useT';
import {
  IDLE_DAYS,
  fromDayKey,
  type AggregatedReport,
  type Delta,
  type PeriodComparison,
  type ReportPeriodKind,
  type StuckItem,
} from '@/modules/org-reports';
import type { ReportInsights } from './use-report-insights';
import type { ReportKpi } from './ReportKpis';

type Tr = Pick<Translator<'orgAdmin'>, 't' | 'tp' | 'locale'>;

/** Tâches citées par mesure, à l'écran comme au PDF. */
const SHOWN = 5;

const num = (tr: Tr, value: number) => new Intl.NumberFormat(tr.locale, { maximumFractionDigits: 1 }).format(value);

const reference = (tr: Tr, kind: ReportPeriodKind, days: number): string =>
  kind === 'day' ? tr.t('lot12Reports.refDay')
    : kind === 'week' ? tr.t('lot12Reports.refWeek')
      : kind === 'month' ? tr.t('lot12Reports.refMonth')
        : tr.tp('lot12Reports.refCustom', days);

/** « 2 de moins que la semaine précédente ». */
export const deltaText = (tr: Tr, kind: ReportPeriodKind, cmp: PeriodComparison, d: Delta): string => {
  const change = d.delta > 0 ? tr.tp('lot12Reports.more', d.delta)
    : d.delta < 0 ? tr.tp('lot12Reports.less', -d.delta)
      : tr.t('lot12Reports.same');
  return `${change} ${reference(tr, kind, cmp.windows.days)}`;
};

/** « 1 j de plus que la semaine précédente » : un écart en jours, pas en tâches. */
const delayChangeText = (tr: Tr, kind: ReportPeriodKind, cmp: PeriodComparison, d: Delta): string => {
  const change = d.delta > 0 ? tr.t('lot12Reports.daysMore', { value: num(tr, d.delta) })
    : d.delta < 0 ? tr.t('lot12Reports.daysLess', { value: num(tr, -d.delta) })
      : tr.t('lot12Reports.same');
  return `${change} ${reference(tr, kind, cmp.windows.days)}`;
};

/** Ce qui rend la comparaison lisible quand la période n'est pas finie. */
const windowNote = (tr: Tr, kind: ReportPeriodKind, cmp: PeriodComparison, today: string): string | null => {
  if (kind === 'day') return cmp.windows.current.to === today ? tr.t('lot12Reports.dayRunning') : null;
  return cmp.windows.partial ? tr.tp('lot12Reports.sameDays', cmp.windows.days) : null;
};

/** « mardi 22 décembre 2026 », « décembre 2026 » ou « Du 21 au 27 déc. ». */
export const formatPeriod = (tr: Tr, kind: ReportPeriodKind, from: string, to: string): string => {
  const day = (key: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(tr.locale, opts).format(fromDayKey(key));
  if (kind === 'day') return day(from, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (kind === 'month') return day(from, { month: 'long', year: 'numeric' });
  return tr.t(kind === 'week' ? 'reports.weekOf' : 'reports.rangeOf', {
    from: day(from, { day: 'numeric', month: 'short' }),
    to: day(to, { day: 'numeric', month: 'short', year: 'numeric' }),
  });
};

/** Rien à lire sans comparaison ni journée connue. */
export const readingOf = (
  tr: Tr,
  kind: ReportPeriodKind,
  cmp: PeriodComparison | null,
  today: string,
  daysCovered: number,
): string | null => (cmp && daysCovered > 0 ? headline(tr, kind, cmp, today) : null);

/**
 * La phrase de lecture. Elle cite le nombre de la FENÊTRE comparée, pas celui de
 * la carte : sur un mois plus long que le précédent, les deux peuvent différer.
 */
const headline = (
  tr: Tr,
  kind: ReportPeriodKind,
  cmp: PeriodComparison,
  today: string,
): string => {
  if (!cmp.tasks) return tr.t('lot12Reports.noComparison');
  const note = windowNote(tr, kind, cmp, today);
  return `${tr.tp('lot12Reports.tasksDone', cmp.tasks.current)}, ${deltaText(tr, kind, cmp, cmp.tasks)}${note ? ` (${note})` : ''}.`;
};

export const sinceText = (tr: Tr, days: number | null): string =>
  days === null ? tr.t('lot12Reports.sinceUnknown')
    : days === 0 ? tr.t('lot12Reports.sinceToday')
      : tr.t('lot12Reports.since', { value: num(tr, days) });

/** Les quatre chiffres clés, chacun avec son écart quand il est connu. */
export const buildKpis = (tr: Tr, report: AggregatedReport, comparison: PeriodComparison | null): ReportKpi[] => [
  { label: tr.t('reports.kpiTasks'), value: report.tasks.length, change: comparison?.tasks ?? null },
  { label: tr.t('reports.kpiProjects'), value: report.projects.length, change: comparison?.projects ?? null },
  { label: tr.t('reports.kpiKrs'), value: report.krs.length, change: comparison?.krs ?? null },
  { label: tr.t('reports.kpiEvents'), value: report.events.length, change: comparison?.events ?? null },
];

export interface StuckBlock {
  key: 'delay' | 'blocked' | 'validation' | 'idle';
  title: string;
  value: string;
  detail: string | null;
  items: { id: string; name: string; meta: string }[];
  more: string | null;
}

export const stuckBlocks = (
  tr: Tr,
  kind: ReportPeriodKind,
  insights: ReportInsights,
): StuckBlock[] => {
  const blocks: StuckBlock[] = [];
  const { delay, comparison, projectNames } = insights;

  // Sans aucune tâche datée, il n'y a pas de retard à mesurer.
  if (delay && delay.current.dated > 0) {
    const { current, change } = delay;
    const detail = current.late === 0
      ? tr.t('lot12Reports.noDelay')
      : [
          tr.tp('lot12Reports.delayDetail', current.late, { dated: current.dated }),
          change && comparison ? delayChangeText(tr, kind, comparison, change) : null,
        ].filter(Boolean).join(' · ');
    blocks.push({
      key: 'delay',
      title: tr.t('lot12Reports.delayTitle'),
      value: tr.t('lot12Reports.days', { value: num(tr, current.median ?? 0) }),
      detail,
      items: [],
      more: null,
    });
  }

  const list = (
    key: StuckBlock['key'],
    title: string,
    items: StuckItem[] | null,
    detail: string | null,
  ) => {
    if (!items) return;
    blocks.push({
      key,
      title,
      value: items.length === 0 ? tr.t('lot12Reports.none') : num(tr, items.length),
      detail: items.length === 0 ? null : detail,
      items: items.slice(0, SHOWN).map((i) => ({
        id: i.id,
        name: i.name,
        meta: [projectNames.get(i.projectId), sinceText(tr, i.days)].filter(Boolean).join(' · '),
      })),
      more: items.length > SHOWN ? tr.tp('lot12Reports.others', items.length - SHOWN) : null,
    });
  };

  list('blocked', tr.t('lot12Reports.blockedTitle'), insights.blocked, null);
  list(
    'validation',
    tr.t('lot12Reports.validationTitle'),
    insights.validations,
    insights.validationWait === null
      ? null
      : tr.t('lot12Reports.medianWait', { value: tr.t('lot12Reports.days', { value: num(tr, insights.validationWait) }) }),
  );
  list(
    'idle',
    tr.t('lot12Reports.idleTitle', { days: IDLE_DAYS }),
    insights.idle,
    tr.t('lot12Reports.idleNote'),
  );
  return blocks;
};
