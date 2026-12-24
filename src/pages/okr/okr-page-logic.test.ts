import { describe, it, expect } from 'vitest';
import { changedOkrFields, okrEdit, getProgress, filterObjectivesByCategories, shouldReopenOnDeadlineExtension } from './okr-page-logic';
import type { KeyResult } from '@/modules/okrs';

const kr = (currentValue: number, targetValue: number): KeyResult =>
  ({ id: 'k', title: 't', currentValue, targetValue } as KeyResult);

describe('getProgress', () => {
  it('returns 0 for no key results', () => {
    expect(getProgress([])).toBe(0);
  });
  it('averages the per-KR percentages and rounds', () => {
    expect(getProgress([kr(5, 10), kr(10, 10)])).toBe(75); // (50 + 100) / 2
  });
  it('guards against zero targetValue (counts as 0%)', () => {
    expect(getProgress([kr(3, 0), kr(10, 10)])).toBe(50); // (0 + 100) / 2
  });
  it('caps are not applied (raw average) — over-100 KR contributes its raw %', () => {
    expect(getProgress([kr(20, 10)])).toBe(200);
  });
});

describe('filterObjectivesByCategories', () => {
  const objs = [
    { id: 'a', completed: false, category: 'work' },
    { id: 'b', completed: true, category: 'work' },
    { id: 'c', completed: false, category: 'home' },
  ];

  it('an empty set returns every non-completed objective', () => {
    expect(filterObjectivesByCategories(objs, new Set()).map(o => o.id)).toEqual(['a', 'c']);
  });
  it('a completed objective is excluded even if its category is active', () => {
    expect(filterObjectivesByCategories(objs, new Set(['work'])).map(o => o.id)).toEqual(['a']);
  });
  it('several active categories act as an OR', () => {
    expect(filterObjectivesByCategories(objs, new Set(['work', 'home'])).map(o => o.id)).toEqual(['a', 'c']);
  });
  it('a category absent from the active set is excluded', () => {
    expect(filterObjectivesByCategories(objs, new Set(['home'])).map(o => o.id)).toEqual(['c']);
  });
});

describe('shouldReopenOnDeadlineExtension', () => {
  const NOW = new Date('2026-06-10T12:00:00.000Z');

  it('rouvre un OKR terminé, dont la deadline était dépassée, repoussée dans le futur', () => {
    expect(shouldReopenOnDeadlineExtension(
      { completed: true, endDate: '2026-06-01T00:00:00.000Z' },
      '2026-07-01T00:00:00.000Z',
      NOW,
    )).toBe(true);
  });

  it('ne rouvre pas un OKR non complété (rien à rouvrir)', () => {
    expect(shouldReopenOnDeadlineExtension(
      { completed: false, endDate: '2026-06-01T00:00:00.000Z' },
      '2026-07-01T00:00:00.000Z',
      NOW,
    )).toBe(false);
  });

  it('ne rouvre pas un OKR complété EN AVANCE (deadline pas encore dépassée)', () => {
    expect(shouldReopenOnDeadlineExtension(
      { completed: true, endDate: '2026-07-01T00:00:00.000Z' },
      '2026-08-01T00:00:00.000Z',
      NOW,
    )).toBe(false);
  });

  it('ne rouvre pas si la nouvelle date reste dans le passé', () => {
    expect(shouldReopenOnDeadlineExtension(
      { completed: true, endDate: '2026-06-01T00:00:00.000Z' },
      '2026-06-05T00:00:00.000Z',
      NOW,
    )).toBe(false);
  });
});

describe('changedOkrFields', () => {
  const kr = { id: 'k1', title: 'Lire', currentValue: 2, targetValue: 10, unit: '', completed: false, estimatedTime: 0, completedAt: null, weight: 1 };
  const form = {
    title: 'Culture', description: '', category: 'c', progress: 20, completed: false,
    keyResults: [kr], startDate: '2026-01-01', endDate: '2026-12-31',
  };
  const opened = { id: 'o1', ...form };

  it('renommer l objectif ne renvoie pas ses résultats clés (avancés ailleurs entre-temps)', () => {
    expect(changedOkrFields(opened, { ...form, title: 'Lecture' })).toEqual({ title: 'Lecture' });
  });

  it('un résultat clé modifié part avec la progression', () => {
    const keyResults = [{ ...kr, currentValue: 5 }];
    expect(changedOkrFields(opened, { ...form, keyResults, progress: 50 })).toEqual({ keyResults, progress: 50 });
  });

  it('une date de même jour écrite en instant n est pas un changement', () => {
    const instant = { ...opened, endDate: new Date(2026, 11, 31).toISOString() };
    expect(changedOkrFields(instant, form)).toEqual({});
  });
});

describe('okrEdit', () => {
  it('joint les valeurs lues à l’ouverture, pas celles du formulaire', () => {
    const opened = { id: 'o', title: 'A', description: '', category: '', completed: true, progress: 0, startDate: '2026-01-01', endDate: '2026-02-01', keyResults: [kr(4, 10)] };
    const form = { ...opened, keyResults: [kr(9, 10)] };
    expect(okrEdit(opened, form, { completed: false })).toEqual({
      id: 'o',
      updates: { keyResults: form.keyResults, progress: 0, completed: false },
      openedKrValues: { k: 4 },
    });
    expect(okrEdit(opened, opened).updates).toEqual({});
  });
});
