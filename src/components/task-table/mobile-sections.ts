import { daysUntilDeadline } from '@/lib/deadline';
import type { UnifiedTaskRow } from './list';

/** Où tombe l'échéance d'une ligne : une section par jour sur sept jours, puis « Plus tard ». */
export type SectionKey = 'late' | `day-${number}` | 'later' | 'none';

export interface SectionRow {
  kind: 'section';
  id: string;
  section: SectionKey;
  /** Une échéance de la section, pour nommer son jour. */
  deadline?: string;
}

export function sectionOf(deadline: string | undefined | null): SectionKey {
  if (!deadline) return 'none';
  const days = daysUntilDeadline(deadline);
  if (!Number.isFinite(days)) return 'none';
  if (days < 0) return 'late';
  return days < 7 ? `day-${days}` : 'later';
}

/**
 * Bloc teinté d'un jour (`.m-day`, index.css) : chaque ligne en porte un morceau,
 * la liste étant plate pour le virtualiseur. Sans section, rien.
 */
export function dayBlock(section: SectionKey | undefined, last = false) {
  if (!section) return { className: '-mx-gutter' };
  const tint = section === 'late' ? 'late' : section === 'day-0' ? 'today' : 'next';
  return { className: 'm-day', 'data-day': tint, 'data-last': last || undefined };
}

const RANK: Record<string, number> = { late: -1, later: 7, none: 8 };
const rankOf = (key: SectionKey) => RANK[key] ?? Number(key.slice(4));

/**
 * Range les lignes par jour d'échéance. Le tri choisi reste vrai DANS chaque
 * section ; par échéance décroissante, les sections datées s'inversent aussi.
 */
export function withDaySections(rows: UnifiedTaskRow[], reversed = false): (UnifiedTaskRow | SectionRow)[] {
  const groups = new Map<SectionKey, UnifiedTaskRow[]>();
  for (const row of rows) {
    const key = sectionOf(row.task.deadline);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  const keys = [...groups.keys()].sort((a, b) => {
    if (a === 'none' || b === 'none') return rankOf(a) - rankOf(b);
    return reversed ? rankOf(b) - rankOf(a) : rankOf(a) - rankOf(b);
  });
  return keys.flatMap((key) => {
    const group = groups.get(key) ?? [];
    return [{ kind: 'section' as const, id: `section-${key}`, section: key, deadline: group[0]?.task.deadline ?? undefined }, ...group];
  });
}
