import { describe, it, expect } from 'vitest';
import type { TeamKeyResult, TeamOKR } from '@/modules/team-okrs';
import { filterOkrs, okrState, okrCarriers, EMPTY_OKR_FILTERS, okrInPeriod, okrTiming, quarterBounds } from './okr-filters.helpers';

const kr = (over: Partial<TeamKeyResult> = {}): TeamKeyResult => ({
  id: Math.random().toString(36).slice(2), okrId: 'o', orgId: 'org', title: 'kr',
  currentValue: 0, targetValue: 10, completed: false, ...over,
});
const okr = (id: string, keyResults: TeamKeyResult[], teamIds: string[] = []): TeamOKR => ({
  id, orgId: 'org', title: id, createdBy: 'u', createdAt: '', teamIds, keyResults,
});
const none = new Map();

describe('okrState', () => {
  it('le pire état déclaré des KR ouverts l emporte', () => {
    expect(okrState(okr('a', [kr({ health: 'on_track' }), kr({ health: 'off_track' })]), [], none)).toBe('off_track');
    expect(okrState(okr('b', [kr({ health: 'at_risk' }), kr({ health: 'on_track' })]), [], none)).toBe('at_risk');
  });
  it('aucune déclaration : « sans point d étape », jamais « en bonne voie » par défaut', () => {
    expect(okrState(okr('c', [kr()]), [], none)).toBe('no_checkin');
  });
  it('un objectif à 100 % est atteint, même avec un vieux « à risque »', () => {
    expect(okrState(okr('d', [kr({ currentValue: 10, health: 'at_risk' })]), [], none)).toBe('done');
  });
});

describe('filterOkrs', () => {
  const list = [
    okr('ent', [kr({ assigneeId: 'u1' })]),
    okr('prod', [kr({ contributorIds: ['u2'], health: 'at_risk' })], ['t1']),
  ];
  it('équipe : « org » = objectifs sans équipe', () => {
    expect(filterOkrs(list, { ...EMPTY_OKR_FILTERS, team: 'org' }, [], none).map((o) => o.id)).toEqual(['ent']);
    expect(filterOkrs(list, { ...EMPTY_OKR_FILTERS, team: 't1' }, [], none).map((o) => o.id)).toEqual(['prod']);
  });
  it('porteur : responsable OU contributeur d un KR', () => {
    expect(okrCarriers(list[1])).toEqual(new Set(['u2']));
    expect(filterOkrs(list, { ...EMPTY_OKR_FILTERS, person: 'u2' }, [], none).map((o) => o.id)).toEqual(['prod']);
    expect(filterOkrs(list, { ...EMPTY_OKR_FILTERS, person: 'u1' }, [], none).map((o) => o.id)).toEqual(['ent']);
  });
  it('état', () => {
    expect(filterOkrs(list, { ...EMPTY_OKR_FILTERS, state: 'at_risk' }, [], none).map((o) => o.id)).toEqual(['prod']);
  });
});

describe('période des OKR (H1)', () => {
  const today = '2026-02-15';

  it('borne le trimestre civil, année suivante comprise', () => {
    expect(quarterBounds(today)).toEqual({ start: '2026-01-01', end: '2026-03-31' });
    expect(quarterBounds('2026-12-22', 1)).toEqual({ start: '2027-01-01', end: '2027-03-31' });
  });

  it('montre dans les deux trimestres un OKR à cheval', () => {
    const okr = { startDate: '2026-03-15', endDate: '2026-04-15' };
    expect(okrInPeriod(okr, 'current', today)).toBe(true);
    expect(okrInPeriod(okr, 'next', today)).toBe(true);
  });

  it('écarte un OKR fini avant le trimestre ou pas encore commencé, sauf sur « Tous »', () => {
    const past = { startDate: '2025-10-01', endDate: '2025-12-31' };
    const later = { startDate: '2026-07-01', endDate: '2026-09-30' };
    for (const okr of [past, later]) {
      expect(okrInPeriod(okr, 'current', today)).toBe(false);
      expect(okrInPeriod(okr, 'next', today)).toBe(false);
      expect(okrInPeriod(okr, 'all', today)).toBe(true);
    }
  });

  it('garde toujours un OKR sans date, et laisse ouvert le côté sans borne', () => {
    expect(okrInPeriod({}, 'current', today)).toBe(true);
    expect(okrInPeriod({}, 'next', today)).toBe(true);
    expect(okrInPeriod({ startDate: '2025-01-01' }, 'next', today)).toBe(true);
    expect(okrInPeriod({ endDate: '2025-12-31' }, 'current', today)).toBe(false);
  });

  it('compte les jours restants ou écoulés', () => {
    expect(okrTiming({ endDate: '2026-02-27' }, today)).toEqual({ kind: 'upcoming', end: '2026-02-27', days: 12 });
    expect(okrTiming({ endDate: today }, today)).toEqual({ kind: 'today', end: today, days: 0 });
    expect(okrTiming({ endDate: '2026-02-12' }, today)).toEqual({ kind: 'ended', end: '2026-02-12', days: 3 });
    expect(okrTiming({ startDate: '2026-01-01' }, today)).toEqual({ kind: 'noEnd' });
    expect(okrTiming({}, today)).toEqual({ kind: 'noDate' });
  });
});
