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

/** Couleur de l'écran ouvert ; la barre d'état du navigateur le prolonge, elle la prend aussi. */
export function usePageTone(pathname: string, enabled: boolean): PageTone | undefined {
  const tone = pageToneOf(pathname);
  useEffect(() => {
    if (!enabled) return;
    const meta = document.querySelector<HTMLMetaElement>(META);
    const shell = document.querySelector<HTMLElement>('[data-mobile-shell]');
    if (!meta || !shell) return;
    meta.content = getComputedStyle(shell).backgroundColor || meta.content;
  }, [tone, enabled]);
  return tone;
}
