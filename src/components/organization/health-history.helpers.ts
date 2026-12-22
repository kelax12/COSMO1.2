// Frise de santé d'un projet : une case par semaine civile (lundi), le dernier
// point publié de chaque semaine. Logique pure.
import { addWeeks, getISOWeek, parseISO, startOfWeek, subWeeks } from 'date-fns';
import type { TeamProjectHealthPoint } from '@/modules/team-projects';

export const HISTORY_WEEKS = 5;

export interface HealthWeek {
  /** Lundi de la semaine. */
  start: Date;
  isoWeek: number;
  /** `null` : aucun point cette semaine-là, ce qui se montre. */
  point: TeamProjectHealthPoint | null;
}

/**
 * Les dernières semaines, de la plus ancienne à celle en cours. La frise ne
 * commence jamais avant le premier point connu : on ne sait rien d'avant.
 */
export function healthWeeks(points: readonly TeamProjectHealthPoint[], now: Date): HealthWeek[] {
  if (points.length === 0) return [];
  const monday = (d: Date) => startOfWeek(d, { weekStartsOn: 1 });
  const lastByWeek = new Map<number, { point: TeamProjectHealthPoint; at: number }>();
  let first = Infinity;
  for (const point of points) {
    const date = parseISO(point.createdAt);
    const at = date.getTime();
    const key = monday(date).getTime();
    first = Math.min(first, key);
    const known = lastByWeek.get(key);
    if (!known || at > known.at) lastByWeek.set(key, { point, at });
  }
  const current = monday(now);
  const weeks: HealthWeek[] = [];
  for (let start = subWeeks(current, HISTORY_WEEKS - 1); start <= current; start = addWeeks(start, 1)) {
    if (start.getTime() < first) continue;
    weeks.push({ start, isoWeek: getISOWeek(start), point: lastByWeek.get(start.getTime())?.point ?? null });
  }
  return weeks;
}
