import { describe, expect, it } from 'vitest';
import { comparePeriods, comparisonWindows, daysBetween, previousBounds } from './compare';
import { addDays } from './aggregate';
import type { ActivityReportPayload, DailyActivityReport } from './types';

const payload = (tasks: number, events = 0): ActivityReportPayload => ({
  version: 1,
  tasks: Array.from({ length: tasks }, (_, i) => ({
    id: `t${i}`, name: 'x', projectId: null, projectName: null, projectColor: null,
    byId: null, byName: null, at: '2026-12-01T10:00:00Z',
  })),
  events: Array.from({ length: events }, () => ({ userId: 'u', userName: 'u', title: 'e', start: '', end: '' })),
  projects: [], krs: [], teams: [], truncated: false,
});

/** Une journée par jour de la plage ; `tasks` par jour. */
const days = (from: string, to: string, tasks: number, events = 0): DailyActivityReport[] => {
  const out: DailyActivityReport[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) out.push({ day, payload: payload(tasks, events) });
  return out;
};

const week = { from: '2026-12-21', to: '2026-12-27' };

describe('fenêtres de comparaison', () => {
  it('une semaine commencée se compare aux mêmes jours de la précédente', () => {
    expect(comparisonWindows('week', week, '2026-12-23')).toEqual({
      current: { from: '2026-12-21', to: '2026-12-23' },
      previous: { from: '2026-12-14', to: '2026-12-16' },
      days: 3,
      partial: true,
    });
  });

  it('une semaine finie se compare à la semaine précédente entière', () => {
    const w = comparisonWindows('week', week, '2027-01-05');
    expect(w.previous).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(w.partial).toBe(false);
  });

  it('un mois précédent plus court borne les deux côtés', () => {
    const w = comparisonWindows('month', { from: '2026-03-01', to: '2026-03-31' }, '2026-03-30');
    expect(w.days).toBe(28);
    expect(w.current).toEqual({ from: '2026-03-01', to: '2026-03-28' });
    expect(w.previous).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });

  it('une plage libre se compare à autant de jours juste avant', () => {
    expect(previousBounds('custom', { from: '2026-12-10', to: '2026-12-22' })).toEqual({
      from: '2026-11-27', to: '2026-12-09',
    });
  });

  it('compte les jours sans dépendre du changement d’heure du fuseau', () => {
    const tz = process.env.TZ;
    process.env.TZ = 'Europe/Paris';
    try {
      expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
      expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
      expect(previousBounds('week', { from: '2026-03-30', to: '2026-04-05' })).toEqual({
        from: '2026-03-23', to: '2026-03-29',
      });
    } finally {
      process.env.TZ = tz;
    }
  });
});

describe('comparePeriods', () => {
  it('compare au même nombre de jours, jamais à la semaine entière', () => {
    // Lundi et mardi clos, mercredi (aujourd'hui) vide : 2 contre 3 jours à 2.
    const cmp = comparePeriods('week', week, '2026-12-23',
      days('2026-12-21', '2026-12-22', 1), days('2026-12-14', '2026-12-20', 2));
    expect(cmp.tasks).toEqual({ current: 2, previous: 6, delta: -4 });
  });

  it('une période précédente sans rien se compare à zéro', () => {
    const cmp = comparePeriods('week', week, '2027-01-05',
      days(week.from, week.to, 1), days('2026-12-14', '2026-12-20', 0));
    expect(cmp.tasks).toEqual({ current: 7, previous: 0, delta: 7 });
  });

  it('une période précédente sans rapport ne se compare pas', () => {
    const cmp = comparePeriods('week', week, '2027-01-05', days(week.from, week.to, 1), []);
    expect([cmp.tasks, cmp.projects, cmp.krs, cmp.events]).toEqual([null, null, null, null]);
  });

  it('un trou dans la période affichée interdit aussi la comparaison', () => {
    const cmp = comparePeriods('week', week, '2027-01-05',
      days(week.from, '2026-12-25', 1), days('2026-12-14', '2026-12-20', 1));
    expect(cmp.tasks).toBeNull();
  });

  it('les événements et OKR se comparent sur les journées closes seules', () => {
    const cmp = comparePeriods('week', week, '2026-12-23',
      days('2026-12-21', '2026-12-22', 0, 1), days('2026-12-14', '2026-12-20', 0, 1));
    expect(cmp.events).toEqual({ current: 2, previous: 2, delta: 0 });
  });

  it('un lundi n’a aucune journée close : pas de comparaison d’événements', () => {
    const cmp = comparePeriods('week', week, '2026-12-21', [], days('2026-12-14', '2026-12-20', 1));
    expect(cmp.events).toBeNull();
    expect(cmp.tasks).toEqual({ current: 0, previous: 1, delta: -1 });
  });

  it('un extrait tronqué ne compare pas les tâches', () => {
    const current = days(week.from, week.to, 1);
    current[0].payload.truncated = true;
    expect(comparePeriods('week', week, '2027-01-05', current, days('2026-12-14', '2026-12-20', 1)).tasks).toBeNull();
  });
});
