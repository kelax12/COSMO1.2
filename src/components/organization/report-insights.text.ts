// ═══════════════════════════════════════════════════════════════════
// Rapports : les chiffres et « Ce qui bloque ».
// Écrits UNE fois : l'écran et le PDF disent la même chose.
// ═══════════════════════════════════════════════════════════════════

import type { Translator } from '@/i18n/useT';
import { fromDayKey, type AggregatedReport, type ReportPeriodKind, type StuckItem } from '@/modules/org-reports';
import type { ReportInsights } from './use-report-insights';
import type { ReportKpi } from './ReportKpis';

type Tr = Pick<Translator<'orgAdmin'>, 't' | 'tp' | 'locale'>;

/** Tâches citées, à l'écran comme au PDF. */
const SHOWN = 8;

const num = (tr: Tr, value: number) => new Intl.NumberFormat(tr.locale, { maximumFractionDigits: 1 }).format(value);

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

export const sinceText = (tr: Tr, days: number | null): string =>
  days === null ? tr.t('lot12Reports.sinceUnknown')
    : days === 0 ? tr.t('lot12Reports.sinceToday')
      : tr.t('lot12Reports.since', { value: num(tr, days) });

export const buildKpis = (tr: Tr, report: AggregatedReport): ReportKpi[] => [
  { label: tr.t('reports.kpiTasks'), value: report.tasks.length },
  { label: tr.t('reports.kpiProjects'), value: report.projects.length },
  { label: tr.t('reports.kpiKrs'), value: report.krs.length },
  { label: tr.t('reports.kpiEvents'), value: report.events.length },
];

export interface StuckRow {
  id: string;
  kind: 'blocked' | 'validation';
  name: string;
  project: string;
  days: number | null;
  since: string;
}

/** Tâches bloquées et validations en attente, la plus ancienne en tête. `null` : pas encore lues. */
export const stuckRows = (tr: Tr, insights: ReportInsights): { rows: StuckRow[]; more: string | null } | null => {
  const { blocked, validations, projectNames } = insights;
  if (!blocked || !validations) return null;
  const row = (kind: StuckRow['kind']) => (i: StuckItem): StuckRow => ({
    id: i.id, kind, name: i.name, project: projectNames.get(i.projectId) ?? '', days: i.days, since: sinceText(tr, i.days),
  });
  const all = [...blocked.map(row('blocked')), ...validations.map(row('validation'))]
    .sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || a.name.localeCompare(b.name));
  return { rows: all.slice(0, SHOWN), more: all.length > SHOWN ? tr.tp('lot12Reports.others', all.length - SHOWN) : null };
};
