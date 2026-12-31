import { useState, type CSSProperties } from 'react';
import { getProgress, type Objective } from './okr-page-logic';

/**
 * L'objectif en tête de la page mobile : le premier tant qu'on n'en a pas
 * choisi un autre. Rend aussi ce que la page doit porter pour lui, la jauge en
 * fond (`.m-gauge`) ou, sans objectif à montrer, la feuille seule.
 */
export function useFeaturedObjective(visible: Objective[], isMobile: boolean) {
  const [featuredId, setFeaturedId] = useState<string | null>(null);
  const featured = isMobile ? visible.find((objective) => objective.id === featuredId) ?? visible[0] : undefined;
  return {
    featured,
    setFeaturedId,
    gaugeClass: featured ? 'm-gauge' : '',
    gaugeStyle: featured ? ({ '--gauge': `${getProgress(featured.keyResults)}%` } as CSSProperties) : undefined,
    bodyClass: isMobile && !featured ? 'm-sheet' : 'contents',
  };
}
