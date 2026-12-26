/**
 * Temps deja ecoule de l'entree jouee par la copie prerendue (`#lp-hero`), en ms.
 * La copie peint les tuiles des la premiere image et lance leur entree en CSS ;
 * React, qui arrive plus tard, reprend l'animation au meme instant par un retard
 * negatif, au lieu de la rejouer une fois le visiteur deja descendu. A lire au
 * premier rendu, avant que `usePrerenderHeroTakeover` retire la copie.
 */
export function ecouleDansLaCopie(): number {
  if (typeof document === 'undefined') return 0;
  // Une tuile masquee par le point de bascule n'a pas d'animation : la premiere qui joue.
  const debut = [...document.querySelectorAll('#lp-hero .hero-scatter')]
    .map((tuile) => tuile.getAnimations?.()[0]?.startTime)
    .find((instant) => typeof instant === 'number');
  const maintenant = document.timeline?.currentTime;
  // Pas `currentTime` de l'animation : il plafonne a la fin de CETTE tuile,
  // alors que les suivantes jouent encore.
  if (typeof debut !== 'number' || typeof maintenant !== 'number') return 0;
  return Math.max(0, Math.round(maintenant - debut));
}
