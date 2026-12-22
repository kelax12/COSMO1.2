// ═══════════════════════════════════════════════════════════════════
// Filtres de l'onglet OKR : équipe, porteur, état (audit,
// « Filtres : équipe, responsable, état »). Logique PURE.
//
// « Porteur » : le responsable d'un KR (`assigneeId`) OU l'un de ses
// contributeurs (mig. 160). Un objectif n'a pas de responsable propre (#10) :
// on le retrouve par les personnes qui portent ses résultats clés.
// ═══════════════════════════════════════════════════════════════════

import type { KRProjectLink, TeamOKR } from '@/modules/team-okrs';
import type { TeamProjectTaskStats } from '@/modules/team-projects';
import { deadlineDayKey } from '@/lib/deadline';
import { okrRatioPercent } from './okr-execution.helpers';

export type OkrState = 'done' | 'on_track' | 'at_risk' | 'off_track' | 'no_checkin';
export const OKR_STATES: readonly OkrState[] = ['on_track', 'at_risk', 'off_track', 'no_checkin', 'done'];

/**
 * État d'un objectif : atteint (100 %), sinon la santé déclarée sur l'objectif
 * (mig. 273), sinon le PIRE état déclaré parmi ses KR ouverts (un seul KR hors
 * trajectoire suffit à alerter), sinon « sans point d'étape ». Un état n'est jamais inventé : l'absence de déclaration se dit.
 */
export function okrState(
  okr: TeamOKR,
  links: KRProjectLink[],
  statsById: Map<string, TeamProjectTaskStats>,
): OkrState {
  if (okr.keyResults.length > 0 && okrRatioPercent(okr.keyResults, links, statsById) >= 100) return 'done';
  if (okr.health) return okr.health;
  const open = okr.keyResults.filter((k) => !k.completed);
  if (open.some((k) => k.health === 'off_track')) return 'off_track';
  if (open.some((k) => k.health === 'at_risk')) return 'at_risk';
  if (open.some((k) => k.health === 'on_track')) return 'on_track';
  return 'no_checkin';
}

/** Personnes qui portent au moins un KR de l'objectif. */
export function okrCarriers(okr: TeamOKR): Set<string> {
  const out = new Set<string>();
  for (const kr of okr.keyResults) {
    if (kr.assigneeId) out.add(kr.assigneeId);
    for (const id of kr.contributorIds ?? []) out.add(id);
  }
  return out;
}

export interface OkrFilters {
  /** '' = toutes, 'org' = objectifs d'entreprise (sans équipe), sinon un id d'équipe. */
  team: string;
  /** Porteur, ou '' pour tout le monde. */
  person: string;
  /** État, ou '' pour tous. */
  state: OkrState | '';
}

export const EMPTY_OKR_FILTERS: OkrFilters = { team: '', person: '', state: '' };

export function filterOkrs(
  okrs: TeamOKR[],
  f: OkrFilters,
  links: KRProjectLink[],
  statsById: Map<string, TeamProjectTaskStats>,
): TeamOKR[] {
  return okrs.filter((o) => {
    // « Entreprise » = ouvert à tous : ni équipe, ni audience fermée (mig. 205).
    if (f.team === 'org' && (o.teamIds.length > 0 || (o.audience ?? 'org') !== 'org')) return false;
    if (f.team && f.team !== 'org' && !o.teamIds.includes(f.team)) return false;
    if (f.person && !okrCarriers(o).has(f.person)) return false;
    if (f.state && okrState(o, links, statsById) !== f.state) return false;
    return true;
  });
}

// ─── Période (H1) ─────────────────────────────────────────────────────

/** `current` est le défaut : l'écran s'ouvre sur le trimestre en cours. */
export type OkrPeriod = 'current' | 'next' | 'all';
export const OKR_PERIODS: readonly OkrPeriod[] = ['current', 'next', 'all'];

type OkrDates = Pick<TeamOKR, 'startDate' | 'endDate'>;

/** Bornes du trimestre civil, `offset` trimestres après celui de `today` ('YYYY-MM-DD'). */
export function quarterBounds(today: string, offset = 0): { start: string; end: string } {
  const [year, month] = today.split('-').map(Number);
  const first = Math.floor((month - 1) / 3) * 3 + offset * 3;
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { start: iso(new Date(Date.UTC(year, first, 1))), end: iso(new Date(Date.UTC(year, first + 3, 0))) };
}

/**
 * L'objectif recouvre-t-il la période ? Un objectif à cheval sur deux
 * trimestres est dans les deux ; une borne absente laisse ce côté ouvert, donc
 * un objectif sans aucune date reste toujours visible.
 */
export function okrInPeriod(okr: OkrDates, period: OkrPeriod, today: string): boolean {
  if (period === 'all') return true;
  const q = quarterBounds(today, period === 'next' ? 1 : 0);
  const start = deadlineDayKey(okr.startDate);
  const end = deadlineDayKey(okr.endDate);
  return (!start || start <= q.end) && (!end || end >= q.start);
}

export type OkrTiming =
  | { kind: 'noDate' }
  | { kind: 'noEnd' }
  | { kind: 'upcoming' | 'today' | 'ended'; end: string; days: number };

const dayNumber = (key: string) => Date.parse(`${key}T00:00:00Z`) / 86_400_000;

/** Ce que la carte dit des dates : jours restants jusqu'à la fin, ou écoulés depuis. */
export function okrTiming(okr: OkrDates, today: string): OkrTiming {
  const end = deadlineDayKey(okr.endDate);
  if (!end) return { kind: deadlineDayKey(okr.startDate) ? 'noEnd' : 'noDate' };
  const delta = dayNumber(end) - dayNumber(today);
  return { kind: delta > 0 ? 'upcoming' : delta < 0 ? 'ended' : 'today', end, days: Math.abs(delta) };
}

/**
 * Objectifs de la période. Sur le trimestre en cours, un objectif INACHEVÉ dont
 * la fin est passée reste visible et passe en premier, le plus ancien d'abord :
 * il attend une décision. Achevé, il sort avec sa période.
 */
export function okrsForPeriod(
  okrs: TeamOKR[],
  period: OkrPeriod,
  today: string,
  links: KRProjectLink[],
  statsById: Map<string, TeamProjectTaskStats>,
): TeamOKR[] {
  if (period !== 'current') return okrs.filter((o) => okrInPeriod(o, period, today));
  const lateBy = (o: TeamOKR) => {
    const timing = okrTiming(o, today);
    return timing.kind === 'ended' && okrRatioPercent(o.keyResults, links, statsById) < 100 ? timing.days : 0;
  };
  const late = okrs
    .map((okr) => ({ okr, days: lateBy(okr) }))
    .filter((x) => x.days > 0)
    .sort((a, b) => b.days - a.days)
    .map((x) => x.okr);
  const lateSet = new Set(late);
  return [...late, ...okrs.filter((o) => !lateSet.has(o) && okrInPeriod(o, period, today))];
}
