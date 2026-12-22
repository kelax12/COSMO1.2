// ═══════════════════════════════════════════════════════════════════
// ORG-REPORTS MODULE - Comparaison à la période précédente (fonctions pures)
//
// Une période commencée se compare au MÊME NOMBRE DE JOURS de la précédente,
// jamais à une période complète. Et une comparaison n'est rendue que si les
// deux côtés sont connus : une journée close sans rapport est un trou, pas un
// zéro.
// ═══════════════════════════════════════════════════════════════════

import {
  addDays,
  aggregateReports,
  fromDayKey,
  periodBounds,
  shiftPeriod,
  type ReportPeriodKind,
} from './aggregate';
import type { DailyActivityReport } from './types';

export interface DayRange {
  from: string;
  to: string;
}

/** Nombre de jours calendaires de `a` à `b` (clés locales, insensible au changement d'heure). */
export const daysBetween = (a: string, b: string): number => {
  const utc = (key: string) => {
    const d = fromDayKey(key);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((utc(b) - utc(a)) / 86_400_000);
};

export const dayCount = (range: DayRange): number => daysBetween(range.from, range.to) + 1;

/** La période qui précède : jour, semaine ou mois d'avant ; en plage libre, autant de jours. */
export const previousBounds = (kind: ReportPeriodKind, range: DayRange): DayRange => {
  if (kind === 'custom') {
    const to = addDays(range.from, -1);
    return { from: addDays(to, -(dayCount(range) - 1)), to };
  }
  return periodBounds(kind, shiftPeriod(kind, range.from, -1));
};

export interface ComparisonWindows {
  current: DayRange;
  previous: DayRange;
  /** Jours comparés de chaque côté quand la période est commencée. */
  days: number;
  /** La période n'est pas finie : les deux fenêtres ont la même longueur. */
  partial: boolean;
}

const firstDays = (range: DayRange, n: number): DayRange => ({ from: range.from, to: addDays(range.from, n - 1) });

export const comparisonWindows = (kind: ReportPeriodKind, range: DayRange, today: string): ComparisonWindows => {
  const previous = previousBounds(kind, range);
  if (range.to < today) {
    return { current: range, previous, days: dayCount(range), partial: false };
  }
  const elapsed = dayCount({ from: range.from, to: today });
  // Un mois précédent plus court borne les DEUX côtés.
  const days = Math.max(1, Math.min(elapsed, dayCount(previous)));
  return { current: firstDays(range, days), previous: firstDays(previous, days), days, partial: range.to > today };
};

export interface Delta {
  current: number;
  previous: number;
  delta: number;
}

export interface PeriodComparison {
  windows: ComparisonWindows;
  tasks: Delta | null;
  projects: Delta | null;
  krs: Delta | null;
  events: Delta | null;
}

/** Toutes les journées CLOSES de la fenêtre ont-elles leur rapport ? */
const covered = (reports: DailyActivityReport[], range: DayRange, today: string): boolean => {
  const known = new Set(reports.map((r) => r.day));
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) {
    if (day < today && !known.has(day)) return false;
  }
  return true;
};

const delta = (current: number, previous: number): Delta => ({ current, previous, delta: current - previous });

export const comparePeriods = (
  kind: ReportPeriodKind,
  range: DayRange,
  today: string,
  currentReports: DailyActivityReport[],
  previousReports: DailyActivityReport[],
): PeriodComparison => {
  const windows = comparisonWindows(kind, range, today);
  const sides = (current: DayRange, previous: DayRange) => {
    if (!covered(currentReports, current, today) || !covered(previousReports, previous, today)) return null;
    return {
      a: aggregateReports(currentReports, current.from, current.to),
      b: aggregateReports(previousReports, previous.from, previous.to),
    };
  };

  const all = sides(windows.current, windows.previous);

  // La journée en cours, comptée en direct, n'a ni événements ni OKR en
  // progrès : ces deux compteurs se comparent sur les journées closes seules.
  const hasToday = windows.current.to >= today;
  const closedDays = hasToday ? daysBetween(windows.current.from, today) : dayCount(windows.current);
  const closed = !hasToday
    ? all
    : closedDays > 0 ? sides(firstDays(windows.current, closedDays), firstDays(windows.previous, closedDays)) : null;

  return {
    windows,
    tasks: all && !all.a.truncated && !all.b.truncated ? delta(all.a.tasks.length, all.b.tasks.length) : null,
    projects: all ? delta(all.a.projects.length, all.b.projects.length) : null,
    krs: closed ? delta(closed.a.krs.length, closed.b.krs.length) : null,
    events: closed ? delta(closed.a.events.length, closed.b.events.length) : null,
  };
};
