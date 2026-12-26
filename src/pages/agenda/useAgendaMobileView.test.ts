// @vitest-environment jsdom
// ═══════════════════════════════════════════════════════════════════
// Témoin de la bascule Mois → Jour du calendrier MOBILE.
//
// CE QUI EST PROTÉGÉ ICI : qu'un TAP sur une case de mois bascule bien en vue
// Jour sur la date touchée. La bascule existait depuis le 2026-09-05 mais
// n'écoutait que `select`, que `selectLongPressDelay={250}` rend inatteignable
// au tap court : au doigt, rien ne se passait, et à la souris tout marchait —
// un défaut qu'aucun essai au navigateur de bureau ne pouvait montrer.
// Le cas `dateClick` est donc le cœur de ce fichier.
// ═══════════════════════════════════════════════════════════════════
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { CalendarRef } from '@fullcalendar/react';
import type { DateSelectInfo, DatesSetInfo } from '@fullcalendar/react';
import type { DateClickInfo } from '@fullcalendar/react';
import { useAgendaMobileView } from './useAgendaMobileView';

/** Fausse instance FullCalendar : on n'observe que les ordres reçus. */
function fakeCalendar() {
  const api = {
    changeView: vi.fn(),
    gotoDate: vi.fn(),
    unselect: vi.fn(),
    select: vi.fn(),
    prev: vi.fn(),
    next: vi.fn(),
  };
  return { api, instance: { getApi: () => api } as unknown as CalendarRef };
}

function setup() {
  const onDateSelect = vi.fn();
  const applyVisibleRange = vi.fn();
  const { api, instance } = fakeCalendar();
  const rendered = renderHook(() => useAgendaMobileView({ onDateSelect, applyVisibleRange }));
  // Le hook crée sa propre ref : on y branche la fausse instance.
  (rendered.result.current.mobileCalendarRef as { current: CalendarRef | null }).current = instance;
  return { ...rendered, api, onDateSelect, applyVisibleRange };
}

const DAY = new Date('2026-09-24T00:00:00');

describe('useAgendaMobileView — bascule Mois → Jour', () => {
  it('un TAP (dateClick) en vue Mois ouvre la vue Jour sur la date touchée', () => {
    const { result, api } = setup();
    act(() => { result.current.handleMobileSetView('dayGridMonth'); });
    api.changeView.mockClear();

    act(() => {
      result.current.handleMobileDateClick({ date: DAY, jsEvent: null } as unknown as DateClickInfo);
    });

    expect(api.changeView).toHaveBeenCalledWith('timeGridDay');
    expect(api.gotoDate).toHaveBeenCalledWith(DAY);
    expect(result.current.mobileViewMode).toBe('timeGridDay');
    expect(result.current.mobileSelectedDate).toEqual(DAY);
  });

  it('émet un ordre de zoom portant le point touché, différent à chaque bascule', () => {
    const { result, api } = setup();
    act(() => { result.current.handleMobileSetView('dayGridMonth'); });

    act(() => {
      result.current.handleMobileDateClick({
        date: DAY,
        // Un tap au doigt : `clientX` est sur le Touch, pas sur l'événement.
        jsEvent: { changedTouches: [{ clientX: 120, clientY: 300 }] },
      } as unknown as DateClickInfo);
    });
    const first = result.current.mobileZoom;
    expect(first).toMatchObject({ x: 120, y: 300 });

    act(() => { result.current.handleMobileSetView('dayGridMonth'); });
    api.changeView.mockClear();
    act(() => {
      result.current.handleMobileDateClick({
        date: DAY,
        jsEvent: { changedTouches: [{ clientX: 120, clientY: 300 }] },
      } as unknown as DateClickInfo);
    });
    // Même case deux fois de suite : le token doit quand même changer, sinon
    // l'animation ne rejouerait pas.
    expect(result.current.mobileZoom?.token).not.toBe(first?.token);
  });

  it('TEMOIN : deux bascules dans la MÊME milliseconde changent quand même le token', () => {
    // 🔴 Le token venait de `Date.now()`. Sur le runner de CI, deux bascules
    // tombaient dans la même milliseconde : même token, l'animation ne
    // rejouait pas, et ce test échouait une fois sur quelques-unes
    // (`main`, 2026-10-01). L'horloge figée rend le cas déterministe.
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_790_000_000_000);
    try {
      const { result } = setup();
      const tap = () => act(() => {
        result.current.handleMobileDateClick({
          date: DAY,
          jsEvent: { changedTouches: [{ clientX: 10, clientY: 10 }] },
        } as unknown as DateClickInfo);
      });
      act(() => { result.current.handleMobileSetView('dayGridMonth'); });
      tap();
      const first = result.current.mobileZoom?.token;
      act(() => { result.current.handleMobileSetView('dayGridMonth'); });
      tap();
      expect(result.current.mobileZoom?.token).not.toBe(first);
    } finally {
      now.mockRestore();
    }
  });

  it("un appui maintenu (select) en vue Mois bascule aussi, sans ouvrir la carte de création", () => {
    const { result, api, onDateSelect } = setup();
    act(() => { result.current.handleMobileSetView('dayGridMonth'); });
    api.changeView.mockClear();

    act(() => {
      result.current.handleMobileDateSelect({ start: DAY, jsEvent: null } as unknown as DateSelectInfo);
    });

    expect(onDateSelect).not.toHaveBeenCalled();
    expect(api.changeView).toHaveBeenCalledWith('timeGridDay');
  });

  it('souris : select PUIS dateClick sur le même clic ne basculent qu\'une fois', () => {
    const { result, api } = setup();
    act(() => { result.current.handleMobileSetView('dayGridMonth'); });
    api.changeView.mockClear();

    act(() => {
      result.current.handleMobileDateSelect({ start: DAY, jsEvent: null } as unknown as DateSelectInfo);
      result.current.handleMobileDateClick({ date: DAY, jsEvent: null } as unknown as DateClickInfo);
    });

    expect(api.changeView).toHaveBeenCalledTimes(1);
  });

  it('hors vue Mois, un tap ne touche à rien et un select ouvre la création rapide', () => {
    const { result, api, onDateSelect } = setup();
    const select = { start: DAY, end: new Date('2026-09-24T01:00:00'), jsEvent: null } as unknown as DateSelectInfo;

    act(() => {
      result.current.handleMobileDateClick({ date: DAY, jsEvent: null } as unknown as DateClickInfo);
    });
    expect(api.changeView).not.toHaveBeenCalled();
    expect(result.current.mobileZoom).toBeNull();

    act(() => { result.current.handleMobileDateSelect(select); });
    expect(onDateSelect).toHaveBeenCalledWith(select);
  });

  it('un appui maintenu sans glisser vaut une heure, bornée à minuit', () => {
    const { result, api, onDateSelect } = setup();
    const press = (from: string, to: string) => act(() => {
      result.current.handleMobileDateSelect({ start: new Date(from), end: new Date(to), jsEvent: null } as unknown as DateSelectInfo);
    });

    press('2026-09-24T14:00:00', '2026-09-24T14:15:00');
    expect(api.select).toHaveBeenLastCalledWith(new Date('2026-09-24T14:00:00'), new Date('2026-09-24T15:00:00'));
    press('2026-09-24T23:30:00', '2026-09-24T23:45:00');
    expect(api.select).toHaveBeenLastCalledWith(new Date('2026-09-24T23:30:00'), new Date('2026-09-25T00:00:00'));
    expect(onDateSelect).not.toHaveBeenCalled();

    // Dernier quart d'heure : rien à étendre, la carte s'ouvre telle quelle.
    press('2026-09-24T23:45:00', '2026-09-25T00:00:00');
    expect(onDateSelect).toHaveBeenCalledTimes(1);
  });
});

describe('useAgendaMobileView · flèches et sélecteur de vue', () => {
  it('une flèche avance d\'une semaine en vue Jour, d\'un mois en vue Mois', () => {
    const { result, api } = setup();
    act(() => { result.current.handleMobileSelectDate(DAY); });
    api.gotoDate.mockClear();
    act(() => { result.current.handleMobileStep(1); });
    expect(api.gotoDate).toHaveBeenCalledWith(new Date('2026-10-01T00:00:00'));
    expect(api.next).not.toHaveBeenCalled();

    act(() => { result.current.handleMobileSetView('dayGridMonth'); });
    act(() => { result.current.handleMobileStep(-1); });
    expect(api.prev).toHaveBeenCalledTimes(1);
  });

  it('quitter le mois en cours par le sélecteur mène à aujourd\'hui, un autre mois à son 1er', () => {
    const { result, api } = setup();
    const now = new Date();
    act(() => { result.current.handleMobileSetView('dayGridMonth'); });
    // FullCalendar annonce la période visible : le 1er du mois.
    const range = (start: Date) => ({ start, end: start, view: { currentStart: start } }) as unknown as DatesSetInfo;
    act(() => { result.current.handleMobileDatesSet(range(new Date(now.getFullYear(), now.getMonth(), 1))); });
    act(() => { result.current.handleMobileSetView('timeGridDay'); });
    expect((api.changeView.mock.lastCall?.[1] as Date).toDateString()).toBe(now.toDateString());
    expect(result.current.mobileSelectedDate.toDateString()).toBe(now.toDateString());

    act(() => { result.current.handleMobileSetView('dayGridMonth'); });
    const other = new Date(now.getFullYear() + 1, now.getMonth(), 1);
    act(() => { result.current.handleMobileDatesSet(range(other)); });
    act(() => { result.current.handleMobileSetView('timeGridDay'); });
    expect(api.changeView.mock.lastCall?.[1]).toEqual(other);
  });
});
