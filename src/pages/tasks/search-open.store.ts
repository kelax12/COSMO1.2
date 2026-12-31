// ═══════════════════════════════════════════════════════════════════
// « La recherche mobile est ouverte » — lu par la PAGE, écrit par la barre
//
// Le champ prend la place de l'en-tête (cf. `MobileTaskSearch`) : titre, listes
// et pilules de filtre s'effacent pendant la recherche, et la liste de tâches
// aussi tant que rien n'est saisi (les suggestions occupent sa place).
//
// 🔴 État d'ÉCRAN, pas préférence : le dernier abonné parti (page démontée),
// il revient à `false`. Même forme que `quick-filter.store.ts`.
// ═══════════════════════════════════════════════════════════════════
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

let open = false;
const listeners = new Set<() => void>();

const getSnapshot = (): boolean => open;

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) open = false;
  };
};

/** Ouvre ou ferme l'écran de recherche mobile. */
export function setSearchOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  listeners.forEach((fn) => fn());
}

export const SEARCH_INPUT_ID = 'search-tasks-mobile';

/**
 * Ouvre la recherche ET lève le clavier. 🔴 Sur iOS, `focus()` n'ouvre le
 * clavier que PENDANT la tâche du geste : `flushSync` monte le champ dans le
 * clic ; un effet (donc une autre tâche) arriverait trop tard.
 */
export function openTaskSearch(): void {
  flushSync(() => setSearchOpen(true));
  document.getElementById(SEARCH_INPUT_ID)?.focus();
}

/** Referme la recherche et rend le focus à la loupe, son déclencheur. */
export function closeTaskSearch(): void {
  flushSync(() => setSearchOpen(false));
  document.querySelector<HTMLElement>('[data-tutorial-id="tasks-search"]')?.focus({ preventScroll: true });
}

/** Vrai tant que l'écran de recherche mobile est ouvert. */
export function useSearchOpen(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Classes à poser sur les blocs qui s'effacent pendant la recherche.
 *
 * ⚠️ Deux variantes, parce que la classe de RETOUR doit rendre à chaque bloc
 * son affichage NATUREL : `md:block` sur une rangée `flex` la casserait dès que
 * la fenêtre s'élargit pendant une recherche. L'écran est `md:hidden`, mais
 * `searchOpen`, lui, reste vrai.
 *
 * Ici plutôt que dans `TasksPage`, qui frôle son plafond de 600 lignes.
 */
export function useHiddenWhileSearching(searchTerm: string): { block: string; flex: string; header: string; list: string; sheet: string } {
  const open = useSearchOpen();
  return {
    block: open ? 'hidden md:block' : '',
    flex: open ? 'hidden md:flex' : '',
    // `contents` : l'en-tête mobile est collant, il lui faut la hauteur de la page et non celle de son bloc.
    header: open ? 'hidden md:block' : 'max-md:contents',
    list: open && searchTerm.trim() === '' ? 'hidden md:block' : '',
    // La feuille de la liste, vide tant qu'on n'a rien tapé : les suggestions ont la leur.
    sheet: open && searchTerm.trim() === '' ? 'max-md:hidden' : 'max-md:block',
  };
}
