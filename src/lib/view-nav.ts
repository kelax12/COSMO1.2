// Transitions de page mobiles (point 16 du design mobile) : poussée, retour,
// fondu entre onglets, et carte qui s'agrandit (point 17).
//
// Le mouvement est en CSS (`html[data-vt=…]`, src/index.css, sous 768 px) ;
// ce module pose l'attribut le temps de la transition puis le retire. Sans
// View Transitions API (Firefox, Safari < 18), sans mobile, ou sous mouvement
// réduit, la navigation se fait telle quelle : l'effet est un bonus, jamais
// une condition.
import { flushSync } from 'react-dom';
import type { NavigateFunction } from 'react-router';

export type ViewTransitionKind = 'push' | 'pop' | 'fade' | 'task';

const MOBILE_QUERY = '(max-width: 767px)';

interface ViewTransitionLike {
  finished: Promise<void>;
}

type StartViewTransition = (cb: () => void) => ViewTransitionLike;

function startFn(): StartViewTransition | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  const start = (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition;
  if (typeof start !== 'function') return null;
  if (!window.matchMedia?.(MOBILE_QUERY).matches) return null;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  return start.bind(document);
}

/**
 * Lance `update` dans une transition de vue du genre `kind`. `update` doit
 * rendre l'état final de façon synchrone (il est enveloppé dans `flushSync`).
 */
export function runViewTransition(kind: ViewTransitionKind, update: () => void): void {
  const start = startFn();
  if (!start) {
    update();
    return;
  }
  const root = document.documentElement;
  root.dataset.vt = kind;
  // Le navigateur n'appelle le rappel qu'à la frame suivante. Sans frame
  // (onglet ou panneau masqué, page gelée), le tap ne ferait RIEN : passé
  // 400 ms, on applique l'état nous-mêmes et le rappel tardif ne refait rien.
  let applied = false;
  const apply = () => {
    if (applied) return;
    applied = true;
    flushSync(update);
  };
  const clear = () => {
    if (root.dataset.vt === kind) delete root.dataset.vt;
  };
  try {
    const transition = start(apply);
    transition.finished.finally(clear);
    window.setTimeout(() => {
      if (applied) return;
      clear();
      apply();
    }, 400);
  } catch {
    clear();
    apply();
  }
}

/**
 * Ouvre une fiche en faisant grandir `el` jusqu'à elle (point 17, cartes de
 * l'App Store). `el` porte le nom `task-hero` pour la capture de départ, le
 * perd avant le rendu d'arrivée (deux éléments du même nom annuleraient la
 * transition), et la fiche le reçoit par CSS (`[data-task-hero]`, index.css).
 */
export function openWithHero(el: HTMLElement | null, open: () => void): void {
  if (!el || !startFn()) {
    open();
    return;
  }
  el.style.setProperty('view-transition-name', 'task-hero');
  runViewTransition('task', () => {
    el.style.removeProperty('view-transition-name');
    open();
  });
}

/**
 * Navigue vers `to` avec la transition mobile `kind`.
 *
 * La navigation passe par l'option `viewTransition` de React Router, et pas
 * par `runViewTransition` : le routeur met la route à jour dans une
 * transition React (et attend un éventuel chunk paresseux), un `flushSync`
 * maison capturerait l'écran d'arrivée AVANT qu'il soit peint. L'attribut est
 * retiré après la plus longue animation (380 ms) et une marge.
 */
export function navigateWithTransition(
  navigate: NavigateFunction,
  to: string,
  kind: Exclude<ViewTransitionKind, 'task'> = 'push',
): void {
  const animated = markViewTransition(kind);
  void navigate(to, animated ? { viewTransition: true } : undefined);
}

/**
 * Pose `data-vt=kind` pour la prochaine transition de vue lancée par React
 * Router (un `<NavLink viewTransition>`), et le retire après l'animation.
 * Renvoie `false` là où la transition n'aura pas lieu (pas de mobile, pas
 * d'API, mouvement réduit).
 */
export function markViewTransition(kind: Exclude<ViewTransitionKind, 'task'>): boolean {
  if (!startFn()) return false;
  const root = document.documentElement;
  root.dataset.vt = kind;
  window.setTimeout(() => {
    if (root.dataset.vt === kind) delete root.dataset.vt;
  }, 900);
  return true;
}
