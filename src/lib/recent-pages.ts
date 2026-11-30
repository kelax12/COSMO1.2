// Pages ouvertes récemment, pour la grille de raccourcis de l'accueil mobile
// (point 8 du design mobile). Appareil seulement, `localStorage`, jamais
// synchronisé : c'est un confort de navigation, pas une donnée.
import { readJsonArray, safeSetItem } from '@/lib/safe-json';

const KEY = 'cosmo_recent_pages';
const MAX = 8;

/** Routes qui peuvent devenir un raccourci (les autres sont ignorées). */
export const SHORTCUT_ROUTES = [
  '/tasks',
  '/agenda',
  '/habits',
  '/okr',
  '/statistics',
  '/settings',
  '/entreprise',
] as const;
export type ShortcutRoute = (typeof SHORTCUT_ROUTES)[number];

function isShortcutRoute(path: string): path is ShortcutRoute {
  return (SHORTCUT_ROUTES as readonly string[]).includes(path);
}

/** Note une visite : la page passe en tête, sans doublon. */
export function recordRecentPage(pathname: string): void {
  if (!isShortcutRoute(pathname)) return;
  const current = readRecentPages().filter((p) => p !== pathname);
  safeSetItem(KEY, JSON.stringify([pathname, ...current].slice(0, MAX)));
}

/** Pages récentes, la plus récente d'abord. Valeurs inconnues écartées. */
export function readRecentPages(): ShortcutRoute[] {
  const raw = readJsonArray<unknown>(KEY) ?? [];
  return raw.filter((p): p is ShortcutRoute => typeof p === 'string' && isShortcutRoute(p));
}
