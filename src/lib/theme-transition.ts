import { flushSync } from 'react-dom';

/**
 * Changement de thème en « marée » : le nouveau thème monte du bas de l'écran,
 * crête ondulée qui s'aplatit en arrivant en haut.
 *
 * Mécanique : View Transitions API. Le navigateur fige l'ancien rendu, la mise
 * à jour s'applique, puis on découpe `::view-transition-new(root)` par un
 * polygone animé. Le polygone garde le même nombre de sommets d'une image clé
 * à l'autre : c'est la condition pour que `clip-path` s'interpole.
 *
 * Sans l'API (Firefox ancien, jsdom) le thème change d'un coup. Sous
 * `prefers-reduced-motion`, un fondu court remplace la vague : il n'y a aucun
 * déplacement (WCAG 2.3.3).
 */

const DURATION_MS = 950;
const FADE_MS = 220;
const FRAMES = 32;
const CREST_POINTS = 24;

const easeInOutCubic = (p: number): number =>
  p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

/** Images clés de la vague, en pourcentages du viewport. Exportée pour les tests. */
export function tideKeyframes(): string[] {
  const frames: string[] = [];
  for (let f = 0; f <= FRAMES; f++) {
    const p = f / FRAMES;
    // Part sous le bas (104 %) et finit au-dessus du haut (-4 %) : la crête
    // ne laisse aucune bande de l'ancien thème à la dernière image.
    const level = 104 - easeInOutCubic(p) * 108;
    const amplitude = 1.8 * (1 - p * 0.7);
    const crest: string[] = [];
    for (let i = 0; i <= CREST_POINTS; i++) {
      const x = (i / CREST_POINTS) * 100;
      const y = level + Math.sin((x / 100) * 9.4 + p * 12) * amplitude;
      crest.push(`${x.toFixed(2)}% ${y.toFixed(2)}%`);
    }
    frames.push(`polygon(${crest.join(', ')}, 100% 110%, 0% 110%)`);
  }
  return frames;
}

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Applique `update` (qui doit poser le thème sur `<html>` de façon synchrone)
 * derrière la transition marée.
 */
export function runThemeTransition(update: () => void): void {
  if (typeof document.startViewTransition !== 'function') {
    update();
    return;
  }

  const reduced = prefersReducedMotion();
  const transition = document.startViewTransition(() => flushSync(update));

  transition.ready
    .then(() => {
      const pseudoElement = '::view-transition-new(root)';
      if (reduced) {
        document.documentElement.animate(
          { opacity: [0, 1] },
          { duration: FADE_MS, easing: 'ease-out', pseudoElement },
        );
        return;
      }
      document.documentElement.animate(
        { clipPath: tideKeyframes() },
        { duration: DURATION_MS, easing: 'linear', pseudoElement },
      );
    })
    // Transition sautée (onglet caché, autre transition lancée) : le thème
    // est déjà appliqué par `update`, il n'y a rien à rattraper.
    .catch(() => {});
}
