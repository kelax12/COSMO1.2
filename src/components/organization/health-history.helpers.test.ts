import { describe, it, expect } from 'vitest';
import type { TeamProjectHealth, TeamProjectHealthPoint } from '@/modules/team-projects';
import { healthWeeks } from './health-history.helpers';

const point = (day: string, health: TeamProjectHealth): TeamProjectHealthPoint => ({
  id: day, projectId: 'p', health, note: null, authorId: null, createdAt: `${day}T12:00:00`,
});
// Mardi 22 décembre 2026, semaine 52.
const now = new Date(2026, 11, 22, 9);
const read = (points: TeamProjectHealthPoint[]) => healthWeeks(points, now).map((w) => [w.isoWeek, w.point?.health ?? null]);

describe('healthWeeks', () => {
  it('sans point connu, aucune semaine', () => {
    expect(read([])).toEqual([]);
  });

  it('commence à la semaine du premier point et montre les semaines sans point', () => {
    expect(read([point('2026-12-21', 'on_track'), point('2026-12-09', 'at_risk')]))
      .toEqual([[50, 'at_risk'], [51, null], [52, 'on_track']]);
  });

  it('garde le dernier point de la semaine, dimanche compris', () => {
    expect(read([point('2026-12-20', 'off_track'), point('2026-12-14', 'on_track')])).toEqual([[51, 'off_track'], [52, null]]);
  });

  it('se borne à cinq semaines, même vides', () => {
    expect(read([point('2026-06-01', 'on_track')])).toEqual([48, 49, 50, 51, 52].map((w) => [w, null]));
  });
});
