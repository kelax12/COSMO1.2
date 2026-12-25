import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UnifiedTaskRow } from './list';
import { sectionOf, withDaySections } from './mobile-sections';

const row = (id: string, deadline?: string) => ({ kind: 'perso', id, task: { id, deadline } }) as unknown as UnifiedTaskRow;

describe('sections par jour de la liste mobile', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 25, 12)); });
  afterEach(() => { vi.useRealTimers(); });

  it('range une échéance dans sa section', () => {
    expect(sectionOf('2026-12-22')).toBe('late');
    expect(sectionOf('2026-12-25')).toBe('day-0');
    expect(sectionOf('2026-12-31')).toBe('day-6');
    expect(sectionOf('2027-01-01')).toBe('later');
    expect(sectionOf(undefined)).toBe('none');
  });

  it('retard d abord, sans échéance en dernier, ordre reçu gardé dans la section', () => {
    const rows = [row('sans'), row('b', '2026-12-25'), row('tard', '2027-02-01'), row('a', '2026-12-25'), row('retard', '2026-12-20')];
    expect(withDaySections(rows).map((r) => r.id)).toEqual([
      'section-late', 'retard', 'section-day-0', 'b', 'a', 'section-later', 'tard', 'section-none', 'sans',
    ]);
  });

  it('échéance décroissante : les jours s inversent, « sans échéance » reste en dernier', () => {
    const rows = [row('sans'), row('demain', '2026-12-26'), row('retard', '2026-12-20')];
    expect(withDaySections(rows, true).filter((r) => r.kind === 'section').map((r) => r.id))
      .toEqual(['section-day-1', 'section-late', 'section-none']);
  });
});
