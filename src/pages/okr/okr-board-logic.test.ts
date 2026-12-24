import { describe, it, expect } from 'vitest';
import type { KeyResult } from '@/modules/okrs';
import type { Objective } from './okr-page-logic';
import { curveAt, elapsedRatio, krRatio, objectivePace, parseKrInput, progressCurve } from './okr-board-logic';

const NOW = new Date('2026-06-11T12:00:00.000Z');
const kr = (id: string, currentValue: number, targetValue: number): KeyResult =>
  ({ id, title: id, currentValue, targetValue, unit: '', completed: currentValue >= targetValue, estimatedTime: 0 });
const okr = (keyResults: KeyResult[], over: Partial<Objective> = {}): Objective => ({
  id: 'o', title: 'o', description: '', category: '', progress: 0, completed: false, keyResults,
  startDate: '2026-06-01T12:00:00.000Z', endDate: '2026-06-21T12:00:00.000Z', ...over,
});

describe('elapsedRatio', () => {
  it('rend la part écoulée, bornée à la période', () => {
    expect(elapsedRatio(okr([]), NOW)).toBe(0.5);
    expect(elapsedRatio(okr([]), new Date('2026-05-01'))).toBe(0);
    expect(elapsedRatio(okr([]), new Date('2026-08-01'))).toBe(1);
  });
  it('rend null sans période lisible', () => {
    expect(elapsedRatio(okr([], { endDate: '' }), NOW)).toBeNull();
    expect(elapsedRatio(okr([], { endDate: '2026-06-01T12:00:00.000Z' }), NOW)).toBeNull();
  });
});

describe('krRatio', () => {
  it('borne à [0, 1] et neutralise une cible nulle (B17)', () => {
    expect(krRatio(kr('a', 15, 10))).toBe(1);
    expect(krRatio(kr('a', 5, 0))).toBe(0);
  });
});

describe('objectivePace', () => {
  it('compte les résultats clés en retard même si la moyenne est bonne', () => {
    expect(objectivePace(okr([kr('a', 10, 10), kr('b', 10, 10), kr('c', 2, 10)]), NOW)).toEqual({ kind: 'late', count: 1 });
  });
  it('distingue en avance et dans les temps', () => {
    expect(objectivePace(okr([kr('a', 9, 10)]), NOW)).toEqual({ kind: 'ahead' });
    expect(objectivePace(okr([kr('a', 5, 10)]), NOW)).toEqual({ kind: 'onTrack' });
  });
  it('dit échu un jour révolu, pas le jour même', () => {
    expect(objectivePace(okr([kr('a', 9, 10)], { endDate: '2026-06-09T12:00:00.000Z' }), NOW)).toEqual({ kind: 'overdue' });
    expect(objectivePace(okr([kr('a', 10, 10)], { endDate: '2026-06-11T12:00:00.000Z' }), NOW).kind).not.toBe('overdue');
  });
});

describe('progressCurve', () => {
  const line = (day: string) => ({ krId: 'a', completedAt: `2026-06-${day}T12:00:00.000Z` });

  it('remonte le journal et finit sur la progression actuelle', () => {
    const points = progressCurve(okr([kr('a', 2, 4)]), [line('03'), line('09')], { now: NOW });
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points.find((p) => p.x >= 0.25)!.y).toBe(25);
    expect(points[points.length - 1]).toEqual({ x: 0.5, y: 50 });
  });
  it('compte comme acquis au départ ce que le journal ne raconte pas', () => {
    expect(progressCurve(okr([kr('a', 2, 4)]), [], { now: NOW })[0].y).toBe(50);
    expect(progressCurve(okr([kr('a', 2, 4)]), [], { now: NOW, spreadUnrecorded: true })[0].y).toBe(0);
  });
  it('ignore les lignes d’un autre objectif et ne dépasse jamais la valeur actuelle', () => {
    const points = progressCurve(okr([kr('a', 1, 4)]), [line('02'), line('03'), { krId: 'z', completedAt: '2026-06-02' }], { now: NOW });
    expect(Math.max(...points.map((p) => p.y))).toBe(25);
  });
  it('ne trace rien avant le début ni sans période', () => {
    expect(progressCurve(okr([kr('a', 1, 4)]), [], { now: new Date('2026-05-01') })).toEqual([]);
    expect(progressCurve(okr([kr('a', 1, 4)], { endDate: '' }), [], { now: NOW })).toEqual([]);
  });
});

describe('parseKrInput', () => {
  it('accepte entiers et virgule, refuse le reste', () => {
    expect(parseKrInput(' 12 ')).toBe(12);
    expect(parseKrInput('7,5')).toBe(7.5);
    expect(parseKrInput('0')).toBe(0);
    for (const bad of ['', 'abc', '-3', '1e999']) expect(parseKrInput(bad)).toBeNull();
  });
});

describe('curveAt', () => {
  const points = [{ x: 0, y: 10 }, { x: 0.2, y: 30 }, { x: 0.5, y: 30 }];
  it('lit la courbe entre deux points, et rien après le dernier', () => {
    expect(curveAt(points, 0)).toEqual({ x: 0, y: 10 });
    expect(curveAt(points, 0.1)?.y).toBeCloseTo(20);
    expect(curveAt(points, 0.5)?.y).toBe(30);
    expect(curveAt(points, 0.6)).toBeNull();
    expect(curveAt([], 0.1)).toBeNull();
  });
});
