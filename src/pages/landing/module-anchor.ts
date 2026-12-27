// Ancres des cinq modules de la section « Fonctionnalités » du parcours perso.

export type ModuleId = 'tasks' | 'habits' | 'agenda' | 'okr' | 'stats';

const PREFIXE = 'module-';

export const moduleAnchorId = (id: ModuleId): string => `${PREFIXE}${id}`;
export const moduleHref = (id: ModuleId): string => `#${moduleAnchorId(id)}`;

/** Rang du module visé par un `#hash`, ou `null` s'il ne vise aucun module. */
export function moduleIndexOf(hash: string, ids: readonly ModuleId[]): number | null {
  const index = ids.findIndex((id) => moduleHref(id) === hash);
  return index === -1 ? null : index;
}

/**
 * Part du défilement épinglé (0 à 1) où le panneau `index` est posé.
 *
 * La transition vers le panneau `i` va de `i` à `i + 0,85` dans la timeline de
 * `FeaturesSection` ; on vise `i + 0,92`, juste après. Plafonné sous 1 : à 1,
 * le deck se désépingle.
 */
export function deckProgress(index: number, duration: number): number {
  if (index <= 0 || duration <= 0) return 0;
  return Math.min(0.995, (index + 0.92) / duration);
}
