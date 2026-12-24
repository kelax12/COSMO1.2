// Logique pure de la page Objectifs sur ordinateur : rythme et courbe.
import type { KeyResult } from '@/modules/okrs';
import { recalcProgress } from '@/modules/okrs';
import { daysUntilDeadline } from '@/lib/deadline';
import type { Objective } from './okr-page-logic';

/** Écart toléré avec le rythme prévu avant de parler de retard ou d'avance. */
const PACE_MARGIN = 0.02;

/** Part du temps écoulé (0 à 1), `null` si les dates ne définissent pas de période. */
export function elapsedRatio(o: Pick<Objective, 'startDate' | 'endDate'>, now: Date = new Date()): number | null {
  const start = new Date(o.startDate).getTime();
  const total = new Date(o.endDate).getTime() - start;
  if (!Number.isFinite(total) || total <= 0) return null;
  return Math.min(Math.max((now.getTime() - start) / total, 0), 1);
}

/** Avancement d'un résultat clé (0 à 1) ; cible nulle = 0 (B17). */
export const krRatio = (kr: Pick<KeyResult, 'currentValue' | 'targetValue'>): number =>
  kr.targetValue > 0 ? Math.min(Math.max(kr.currentValue / kr.targetValue, 0), 1) : 0;

export type ObjectivePace =
  | { kind: 'overdue' }
  | { kind: 'late'; count: number }
  | { kind: 'ahead' | 'onTrack' };

/** Où en est l'objectif par rapport au rythme prévu, un résultat clé après l'autre. */
export function objectivePace(o: Objective, now: Date = new Date()): ObjectivePace {
  if (daysUntilDeadline(o.endDate, undefined, now) < 0) return { kind: 'overdue' };
  const elapsed = elapsedRatio(o, now);
  if (elapsed === null) return { kind: 'onTrack' };
  const count = o.keyResults.filter((kr) => krRatio(kr) < elapsed - PACE_MARGIN).length;
  if (count > 0) return { kind: 'late', count };
  return { kind: recalcProgress(o.keyResults).progress / 100 > elapsed + PACE_MARGIN ? 'ahead' : 'onTrack' };
}

/** `x` : part de la période écoulée (0 à 1) ; `y` : progression (0 à 100). */
export interface CurvePoint { x: number; y: number }

const CURVE_STEPS = 32;

/**
 * Progression passée, reconstruite À REBOURS depuis les valeurs actuelles : le
 * journal porte une ligne par unité gagnée. Ce qu'il ne raconte pas (valeur
 * saisie à la création, écriture au-delà du cap) compte comme acquis au départ.
 * `spreadUnrecorded` l'étale sur la période : réservé à la démo, dont le journal
 * n'est qu'un échantillon.
 */
export function progressCurve(
  o: Objective,
  journal: readonly { krId: string; completedAt: string }[],
  { now = new Date(), spreadUnrecorded = false }: { now?: Date; spreadUnrecorded?: boolean } = {},
): CurvePoint[] {
  const elapsed = elapsedRatio(o, now);
  if (!elapsed) return [];
  const start = new Date(o.startDate).getTime();
  const end = Math.min(now.getTime(), new Date(o.endDate).getTime());
  const gains = new Map<string, number[]>(o.keyResults.map((kr) => [kr.id, []]));
  for (const line of journal) gains.get(line.krId)?.push(new Date(line.completedAt).getTime());

  const points = Array.from({ length: CURVE_STEPS }, (_, i): CurvePoint => {
    const part = i / CURVE_STEPS;
    const at = start + part * (end - start);
    const past = o.keyResults.map((kr) => {
      const times = gains.get(kr.id) ?? [];
      const unrecorded = Math.max(kr.currentValue - times.length, 0);
      const gained = times.filter((time) => time <= at).length;
      const value = (spreadUnrecorded ? unrecorded * part : unrecorded) + gained;
      return { ...kr, currentValue: Math.min(value, kr.currentValue) };
    });
    return { x: part * elapsed, y: recalcProgress(past).progress };
  });
  return [...points, { x: elapsed, y: recalcProgress(o.keyResults).progress }];
}

/** Point de la courbe à l'abscisse `x`, entre deux points connus ; `null` là où elle n'est pas tracée. */
export function curveAt(points: readonly CurvePoint[], x: number): CurvePoint | null {
  const next = points.findIndex((p) => p.x >= x);
  if (next < 0 || x < points[0].x) return null;
  const to = points[next];
  const from = points[next - 1] ?? to;
  const part = to.x > from.x ? (x - from.x) / (to.x - from.x) : 1;
  return { x, y: from.y + part * (to.y - from.y) };
}

/** Saisie d'un avancement : virgule acceptée, `null` si ce n'est pas un nombre positif. */
export function parseKrInput(raw: string): number | null {
  const text = raw.trim().replace(',', '.');
  if (!text) return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : null;
}
