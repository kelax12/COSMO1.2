import { describe, it, expect } from 'vitest';
import { isEventPast, todayCompletionReport } from './today-moments.helpers';
import type { CalendarEvent } from '@/modules/events';

const event = (id: string, iso: string, title = id): CalendarEvent =>
  ({ id, title, start: iso, end: iso }) as CalendarEvent;

/** 5 septembre 2026, heure LOCALE — jamais construit depuis une chaîne ISO Z. */
const at = (h: number, m = 0) => new Date(2026, 8, 5, h, m);
const iso = (h: number, m = 0) => at(h, m).toISOString();

describe('todayCompletionReport — maquette 49', () => {
  const habit = (id: string, days: Record<string, boolean>) =>
    ({ id, name: id, completions: days }) as unknown as Parameters<
      typeof todayCompletionReport
    >[0]['habits'][number];

  const doneTask = (id: string, at: Date | null) =>
    ({
      id,
      name: id,
      completed: true,
      completedAt: at ? at.toISOString() : undefined,
    }) as unknown as Parameters<typeof todayCompletionReport>[0]['tasks'][number];

  it("compte ce qui a été fait AUJOURD'HUI, et rend l'heure du dernier", () => {
    const r = todayCompletionReport({
      tasks: [doneTask('t1', at(9, 5)), doneTask('t2', at(18, 42)), doneTask('hier', new Date(2026, 8, 4, 10))],
      habits: [habit('h1', { '2026-09-05': true }), habit('h2', { '2026-09-04': true })],
      events: [event('e', iso(10))],
      now: at(20),
    });
    expect(r).toMatchObject({ tasksDone: 2, habitsDone: 1, eventsToday: 1, total: 4, closedAt: '18:42' });
  });

  it("ne compte comme « à venir » que les rendez-vous PAS ENCORE terminés", () => {
    // Sans cette distinction la journée ne se bouclerait jamais un jour où
    // l'agenda contient quoi que ce soit : un rendez-vous ne se coche pas.
    const passe = { ...event('passe', iso(10)), end: at(11).toISOString() };
    const aVenir = { ...event('a-venir', iso(21)), end: at(22).toISOString() };
    expect(
      todayCompletionReport({ tasks: [], habits: [], events: [passe, aVenir], now: at(20) }).upcomingEvents,
    ).toBe(1);
    expect(
      todayCompletionReport({ tasks: [], habits: [], events: [passe], now: at(20) }).upcomingEvents,
    ).toBe(0);
  });

  it("rend closedAt null plutôt que l'heure courante quand aucun horodatage n'existe", () => {
    const r = todayCompletionReport({
      tasks: [doneTask('sans-date', null)],
      habits: [],
      events: [],
      now: at(20),
    });
    expect(r.closedAt).toBeNull();
    // La tâche n'est pas comptée non plus : rien ne prouve qu'elle l'a été aujourd'hui.
    expect(r.tasksDone).toBe(0);
  });

  it('distingue un compte vide d’une journée bouclée', () => {
    expect(todayCompletionReport({ tasks: [], habits: [], events: [], now: at(20) }).total).toBe(0);
  });
});

describe('isEventPast — maquette 135', () => {
  const now = new Date(2026, 9, 10, 15, 0);
  it('passé quand la fin est atteinte', () => {
    expect(isEventPast({ start: new Date(2026, 9, 10, 10).toISOString(), end: new Date(2026, 9, 10, 11).toISOString() }, now)).toBe(true);
  });
  it('en cours ou à venir : pas passé', () => {
    expect(isEventPast({ start: new Date(2026, 9, 10, 14).toISOString(), end: new Date(2026, 9, 10, 16).toISOString() }, now)).toBe(false);
    expect(isEventPast({ start: new Date(2026, 9, 10, 18, 30).toISOString(), end: '' }, now)).toBe(false);
  });
});
