import React from 'react';
import { useIsMobile } from '@/lib/hooks/use-mobile';

/**
 * La barre des listes a deux places : sur la couleur en tête de page au
 * téléphone, comme les filtres d'Objectifs ; dans la carte de la liste sur
 * ordinateur. Une seule est rendue.
 */
const ListsBarPlace: React.FC<{ at: 'head' | 'card'; className: string; children: React.ReactNode }> = ({ at, className, children }) => {
  const isMobile = useIsMobile();
  if (isMobile !== (at === 'head') || !children) return null;
  return <div className={at === 'head' ? `m-on-tone ${className}` : className}>{children}</div>;
};

export default ListsBarPlace;
