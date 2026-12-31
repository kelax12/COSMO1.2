import { useEffect, useRef, type RefObject } from 'react';
import { addDays } from 'date-fns';
import type { CalendarRef } from '@fullcalendar/react';
import type { MobileView } from './MobileAgenda';

/** Avance d'autant que la grille montre : un jour, deux jours, un mois. */
export const stepBy = (view: MobileView, date: Date, select: (date: Date) => void, calendar: RefObject<CalendarRef | null>) =>
  (direction: 1 | -1) => {
    const api = calendar.current?.getApi();
    if (view !== 'dayGridMonth') select(addDays(date, direction * (view === 'timeGrid2Day' ? 2 : 1)));
    else if (direction === 1) api?.next();
    else api?.prev();
  };

/**
 * Glisser la grille de côté change de jour (de mois en vue Mois). La grille
 * suit le doigt, sort, et la période d'à côté entre par l'autre bord.
 * Rend la ref à poser sur le cadre de la grille.
 * ⚠️ Le bandeau de jours et les flèches du mois restent le chemin sans geste.
 */
export function useSwipePeriod(enabled: boolean, onStep: (direction: 1 | -1) => void): RefObject<HTMLDivElement | null> {
  const shellRef = useRef<HTMLDivElement>(null);
  const stepRef = useRef(onStep);
  useEffect(() => { stepRef.current = onStep; }, [onStep]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell || !enabled) return;
    let detach: (() => void) | undefined;
    let left = false;
    // Hors ligne ou chunk périmé : le bandeau de jours et les flèches restent.
    import('./swipe-period').then(({ attachSwipe }) => {
      if (!left) detach = attachSwipe(shell, (direction) => stepRef.current(direction));
    }).catch(() => {});
    return () => { left = true; detach?.(); };
  }, [enabled]);
  return shellRef;
}
