// Les classes `cosmo-fc-*` sont le seul contrat stable entre FullCalendar 7 et le reste de l'app :
// glisser-tenir (`.cosmo-fc-lane`, `.cosmo-fc-slot`), tutoriel (`.cosmo-fc-dow-3`), défileurs, e2e.
import { describe, expect, it } from 'vitest';
import { COSMO_CALENDAR_SKIN, cosmoEventClass } from './fullcalendar-theme';

describe('COSMO_CALENDAR_SKIN', () => {
  it('distingue colonne horaire et case du mois, et porte le jour de la semaine', () => {
    const mercredi = { isToday: false, dow: 3 };
    expect(COSMO_CALENDAR_SKIN.dayLaneClass(mercredi).split(' ')).toEqual(
      expect.arrayContaining(['cosmo-fc-day', 'cosmo-fc-lane', 'cosmo-fc-dow-3']),
    );
    expect(COSMO_CALENDAR_SKIN.dayCellClass({ isToday: true, dow: 1 }).split(' ')).toEqual(
      expect.arrayContaining(['cosmo-fc-day', 'cosmo-fc-cell', 'cosmo-fc-today']),
    );
  });

  it('marque les lignes horaires mineures', () => {
    expect(COSMO_CALENDAR_SKIN.slotLaneClass({ isMinor: true })).toBe('cosmo-fc-slot cosmo-fc-slot-minor');
    expect(COSMO_CALENDAR_SKIN.slotLaneClass({ isMinor: false })).toBe('cosmo-fc-slot');
  });
});

describe('cosmoEventClass', () => {
  it('ajoute le liseré de conflit et la marque d’aperçu', () => {
    expect(cosmoEventClass('a b', { isMirror: true }, true)).toBe('cosmo-fc-event a b event-conflict cosmo-fc-mirror');
    expect(cosmoEventClass('a', { isMirror: false })).toBe('cosmo-fc-event a');
  });
});
