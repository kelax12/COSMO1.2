import { useEffect, useRef, type RefObject } from 'react';
import { addDays } from 'date-fns';
import type { CalendarRef } from '@fullcalendar/react';
import { haptic, prefersReducedMotion } from '@/components/mobile/mobile-motion';
import type { MobileView } from './MobileAgenda';

/** Au-delà, le doigt immobile tient déjà un créneau ou un événement (FullCalendar : 250 ms). */
const HOLD_MS = 230;
const LOCK_PX = 10;
const COMMIT_PX = 70;
/** Un geste bref et vif suffit, même court (px/ms). */
const FLICK = 0.4;

/** Avance d'autant que la grille montre : un jour, deux jours, un mois. */
export const stepBy = (view: MobileView, date: Date, select: (date: Date) => void, calendar: RefObject<CalendarRef | null>) =>
  (direction: 1 | -1) => {
    const api = calendar.current?.getApi();
    if (view !== 'dayGridMonth') select(addDays(date, direction * (view === 'timeGrid2Day' ? 2 : 1)));
    else if (direction === 1) api?.next();
    else api?.prev();
  };

interface Swipe { x: number; y: number; at: number; dx: number; locked: boolean }

const slide = (el: HTMLElement, from: number, to: number, duration: number) =>
  el.animate?.([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })?.finished;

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
    let swipe: Swipe | null = null;
    let sliding = false;
    const grid = () => shell.firstElementChild as HTMLElement | null;
    const follow = (dx: number | null) => {
      const el = grid();
      if (el) el.style.transform = dx === null || prefersReducedMotion() ? '' : `translateX(${dx}px)`;
    };

    const start = (e: TouchEvent) => {
      swipe = e.touches.length === 1 && !sliding
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp, dx: 0, locked: false }
        : null;
      if (e.touches.length > 1) follow(null);
    };
    const move = (e: TouchEvent) => {
      if (!swipe) return;
      const dx = e.touches[0].clientX - swipe.x;
      const dy = e.touches[0].clientY - swipe.y;
      if (!swipe.locked) {
        if (e.timeStamp - swipe.at > HOLD_MS || Math.abs(dy) > Math.max(LOCK_PX, Math.abs(dx))) { swipe = null; return; }
        if (Math.abs(dx) < LOCK_PX) return;
        swipe.locked = true;
        // FullCalendar renonce à sa sélection et à son toucher dès qu'il voit un défilement.
        window.dispatchEvent(new Event('scroll'));
      }
      swipe.dx = dx;
      follow(dx);
    };
    const end = (e: TouchEvent) => {
      const done = swipe;
      swipe = null;
      const el = grid();
      if (!done?.locked || !el) return;
      follow(null);
      const { dx } = done;
      const still = prefersReducedMotion();
      const flick = Math.abs(dx) > 30 && Math.abs(dx) / Math.max(1, e.timeStamp - done.at) > FLICK;
      if (e.type === 'touchcancel' || (Math.abs(dx) < COMMIT_PX && !flick)) {
        if (!still) void slide(el, dx, 0, 200);
        return;
      }
      const direction = dx < 0 ? 1 : -1;
      const width = shell.clientWidth;
      haptic(8);
      if (still) { stepRef.current(direction); return; }
      sliding = true;
      void Promise.resolve(slide(el, dx, -direction * width, 140)).catch(() => {}).then(() => {
        stepRef.current(direction);
        // `grid()` relu : un changement de vue a pu remonter la grille.
        const next = grid();
        return next ? slide(next, direction * width, 0, 240) : undefined;
      }).catch(() => {}).finally(() => { sliding = false; });
    };

    shell.addEventListener('touchstart', start, { passive: true });
    shell.addEventListener('touchmove', move, { passive: true });
    shell.addEventListener('touchend', end);
    shell.addEventListener('touchcancel', end);
    return () => {
      shell.removeEventListener('touchstart', start);
      shell.removeEventListener('touchmove', move);
      shell.removeEventListener('touchend', end);
      shell.removeEventListener('touchcancel', end);
    };
  }, [enabled]);
  return shellRef;
}
