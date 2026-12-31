import { useEffect } from 'react';

/** Couleur d'un écran sur téléphone : celle de son module (`src/index.css`, « Pleine couleur »). */
export type PageTone = 'home' | 'tasks' | 'agenda' | 'habits' | 'okr' | 'stats' | 'org';

const TONES: Record<string, PageTone> = {
  '/dashboard': 'home',
  '/tasks': 'tasks',
  '/agenda': 'agenda',
  '/habits': 'habits',
  '/okr': 'okr',
  '/statistics': 'stats',
};

/** Sans couleur (Paramètres, Profil…) : la page garde le fond neutre du thème. */
export function pageToneOf(pathname: string): PageTone | undefined {
  if (pathname === '/entreprise' || pathname.startsWith('/entreprise/')) return 'org';
  return TONES[pathname];
}

const META = 'meta[name="theme-color"][media="(max-width: 767px)"]';

/** La barre d'état du navigateur prolonge l'écran : elle en prend la couleur. */
export function useToneThemeColor(tone: PageTone | undefined, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const meta = document.querySelector<HTMLMetaElement>(META);
    const shell = document.querySelector<HTMLElement>('[data-mobile-shell]');
    if (!meta || !shell) return;
    meta.content = getComputedStyle(shell).backgroundColor || meta.content;
  }, [tone, enabled]);
}
