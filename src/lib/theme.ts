// Source de vérité unique du thème COSMO.
//
// La résolution du thème était dupliquée à trois endroits (`src/main.tsx` pour
// l'application avant le premier paint, `src/hooks/useDarkMode.ts` pour l'app
// React, `src/components/ThemeToggle.tsx` pour la liste affichée) — trois
// copies qui pouvaient diverger. Tout passe désormais par ce module.

export type Theme = 'light' | 'dark' | 'gris' | 'noir';

export const THEME_STORAGE_KEY = 'theme';

/** Thèmes proposés dans l'interface. 'dark' et 'noir' existent toujours mais sont masqués. */
export const VISIBLE_THEMES: readonly Theme[] = ['light', 'gris'];

/** Breakpoint mobile — aligné sur `useIsMobile()` (src/lib/hooks/use-mobile.tsx). */
const MOBILE_BREAKPOINT = 768;

export function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark' || value === 'gris' || value === 'noir';
}

/**
 * Thème appliqué quand l'utilisateur n'a jamais choisi.
 *
 * Sur mobile on part sur `gris` (fond graphite + accent bleu, palette GitHub) :
 * c'est la base du design system mobile. Sur desktop on suit la préférence
 * système (`dark` générique) — c'est ce défaut qui s'applique aussi à la
 * landing publique (`resolveInitialTheme()` tourne avant même le routing,
 * dans `main.tsx`), donc il ne doit pas imposer une DA produit spécifique.
 * Le thème `noir` n'est plus proposé (`VISIBLE_THEMES`) : il ne vaut que
 * pour qui l'a déjà enregistré.
 */
export function defaultTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  if (window.innerWidth < MOBILE_BREAKPOINT) return 'gris';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'gris' : 'light';
}

/**
 * Thème persisté s'il est valide, sinon `defaultTheme()`.
 *
 * Migration : `black` (ancien nom de la palette GitHub, renommée `gris` quand
 * le vrai thème Noir — OLED + monochrome — a été restauré comme 4e thème), et
 * les encore plus anciens `midnight`/`monochrome`, sont réécrits vers `gris`
 * en localStorage pour ne pas faire retomber un utilisateur existant sur
 * `defaultTheme()` (qui donnerait `light` sur desktop). Aucun de ces anciens
 * noms ne migre automatiquement vers `noir` — c'est un choix explicite.
 */
export function resolveInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'black' || saved === 'midnight' || saved === 'monochrome') {
      localStorage.setItem(THEME_STORAGE_KEY, 'gris');
      return 'gris';
    }
    if (isTheme(saved)) return saved;
  } catch {
    /* localStorage inaccessible (navigation privée stricte) */
  }
  return defaultTheme();
}

/**
 * Thème imposé par un point d'entrée (démo perso, inscription, outils : en clair) :
 * appliqué tout de suite et enregistré, pour que l'app s'ouvre dessus.
 */
export function enterWithTheme(theme: Theme): void {
  applyTheme(document.documentElement, theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* localStorage inaccessible : le thème vaut pour la session en cours */
  }
}

/**
 * Comme `enterWithTheme`, mais un thème déjà enregistré est respecté : le point
 * d'entrée ne propose son thème qu'à qui n'en a pas (démo entreprise, en clair).
 */
export function enterWithDefaultTheme(theme: Theme): void {
  try {
    if (isTheme(localStorage.getItem(THEME_STORAGE_KEY))) return;
  } catch {
    /* localStorage inaccessible : rien à respecter */
  }
  enterWithTheme(theme);
}

/**
 * Pose les classes du thème sur `<html>`.
 *
 * - `dark` : variants Tailwind `dark:` + bloc `.dark` de src/index.css
 * - `gris` : override graphite/accent bleu (palette GitHub) des variables de couleur
 * - `noir` : override OLED quasi-noir + accent quasi-blanc (haute accessibilité)
 */
export function applyTheme(root: HTMLElement, theme: Theme): void {
  // `test` / `glass` / `midnight` / `monochrome` / `black` : reliquats
  // d'anciens thèmes, purgés au passage.
  root.classList.remove('dark', 'gris', 'noir', 'black', 'test', 'monochrome', 'midnight', 'glass');

  if (theme !== 'light') root.classList.add('dark');
  if (theme === 'gris') root.classList.add('gris');
  if (theme === 'noir') root.classList.add('noir');
  // Lu par la CSS du spinner de démarrage (index.html), que le script inline
  // pose AVANT React depuis le thème enregistré : le spinner, puis celui des
  // pages publiques (`BootScreen`), prennent les couleurs du thème.
  root.setAttribute('data-boot-theme', theme);
}
