import { describe, expect, it } from 'vitest';
import type { KeyResult } from '@/modules/okrs';
import { canArchive } from './okr-page-logic';

const kr = (currentValue: number): KeyResult => ({
  id: `k${currentValue}`, title: 'KR', currentValue, targetValue: 10, unit: '', completed: currentValue >= 10, estimatedTime: 0,
});
const now = new Date('2026-06-15T12:00:00');
const okr = (over: Partial<Parameters<typeof canArchive>[0]>) => ({ completed: false, endDate: '2026-12-31', keyResults: [kr(10), kr(3)], ...over });

describe('canArchive', () => {
  it('propose quand tous les résultats clés sont atteints', () => {
    expect(canArchive(okr({ keyResults: [kr(10), kr(12)] }), now)).toBe(true);
  });
  it('propose quand la date de fin est dépassée, même incomplet', () => {
    expect(canArchive(okr({ endDate: '2026-06-14' }), now)).toBe(true);
  });
  it('ne propose rien en cours, ni le dernier jour, ni une fois archivé', () => {
    expect(canArchive(okr({}), now)).toBe(false);
    expect(canArchive(okr({ endDate: '2026-06-15' }), now)).toBe(false);
    expect(canArchive(okr({ completed: true, endDate: '2026-06-14' }), now)).toBe(false);
  });
});
