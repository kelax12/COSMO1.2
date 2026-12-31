import { useState } from 'react';
import type { Objective } from './okr-page-logic';

/**
 * L'objectif en tête de la page mobile : le premier tant qu'on n'en a pas
 * choisi un autre. `bodyClass` : sans objectif à montrer, la page n'est que la feuille.
 */
export function useFeaturedObjective(visible: Objective[], isMobile: boolean) {
  const [featuredId, setFeaturedId] = useState<string | null>(null);
  const featured = isMobile ? visible.find((objective) => objective.id === featuredId) ?? visible[0] : undefined;
  return {
    featured,
    setFeaturedId,
    bodyClass: isMobile && !featured ? 'm-sheet' : 'contents',
  };
}
