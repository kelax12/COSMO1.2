// Radar, étape B : score d'intention de 1 à 5. Échelle FIXÉE par Axel : ne la changer que sur sa demande (FORMAT.md § Score).
//   1  mention neutre, aucune douleur
//   2  douleur légère, aucun signe de départ
//   3  plainte nette, ou demande d'avis sans plainte
//   4  cherche activement une alternative ET exprime une plainte
//   5  niveau 4 + urgence haute, ou équipe, ou mail pro (inscrit Cosmo compris)

/** Score d'un signal déjà trié et enrichi. Rend { valeur, raisons }. */
export function scorer(tri, enrichissement = {}) {
  const raisons = []
  let v = 1
  if (tri.outil_quitte && tri.plaintes.length > 0) { v = 2; raisons.push(`plainte sur ${tri.outil_quitte}`) }
  if (tri.plaintes.length >= 2 || (tri.plaintes.length >= 1 && tri.urgence !== 'basse')) { v = 3; raisons.push(`plaintes : ${tri.plaintes.join(', ')}`) }
  if (tri.cherche_alternative && v < 3) { v = 3; raisons.push('demande une alternative') }
  if (tri.cherche_alternative && tri.plaintes.length >= 1) { v = 4; raisons.push('cherche activement à partir') }
  if (v === 4) {
    const equipe = ['2-10', '11-50', '51+', 'equipe'].includes(tri.taille_equipe?.tranche)
    if (tri.urgence === 'haute') { v = 5; raisons.push('urgence haute') }
    else if (equipe) { v = 5; raisons.push(`équipe (${tri.taille_equipe.tranche})`) }
    else if (enrichissement.mail_pro) { v = 5; raisons.push('mail pro') }
  }
  if (!tri.outil_quitte && v > 1 && !enrichissement.inscrit_cosmo) { v -= 1; raisons.push('outil non nommé (-1)') }
  return { valeur: Math.max(1, Math.min(5, v)), raisons }
}

/** Ordre du top : score, puis mail pro, puis équipe, puis date la plus récente. */
export function comparer(a, b) {
  return (b.score.valeur - a.score.valeur)
    || (Number(b.enrichissement.mail_pro) - Number(a.enrichissement.mail_pro))
    || (Number(b.tri.taille_equipe.tranche !== 'solo' && b.tri.taille_equipe.tranche !== 'inconnue')
      - Number(a.tri.taille_equipe.tranche !== 'solo' && a.tri.taille_equipe.tranche !== 'inconnue'))
    || String(b.date ?? '').localeCompare(String(a.date ?? ''))
}
