import { useSyncExternalStore } from 'react';

/** Ce qui attend derrière l'avatar : décisions d'entreprise (nombre), ou seulement du nouveau (point). */
export interface MenuSignal { decisions: number; news: boolean }

const NONE: MenuSignal = { decisions: 0, news: false };
let current = NONE;
const listeners = new Set<() => void>();

/** Écrit par `MobileTabBar`, monté une fois ; lu par l'avatar de chaque en-tête et par le menu. */
export function publishMenuSignal(next: MenuSignal = NONE): void {
  if (next.decisions === current.decisions && next.news === current.news) return;
  current = next;
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
};

export const useMenuSignal = (): MenuSignal => useSyncExternalStore(subscribe, () => current, () => NONE);
