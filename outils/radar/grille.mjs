// Radar, étape B : grille de tri d'un signal (heuristique, sans réseau ni LLM).
// Contrat d'entrée et de sortie : outils/radar/FORMAT.md.

/** Outils concurrents suivis, détectés par leur nom dans le texte. */
export const OUTILS = {
  notion: /\bnotion\b/i,
  clickup: /\bclick\s?up\b/i,
  asana: /\basana\b/i,
  monday: /\bmonday(\.com)?\b/i,
  trello: /\btrello\b/i,
  todoist: /\btodoist\b/i,
  jira: /\bjira\b/i,
}

/** Familles de plainte. Lexique fr + en. */
export const PLAINTES = {
  prix: /\b(prix|cher|chère|tarif|abonnement|price|pricing|expensive|cost(ly)?|per seat|par utilisateur|facture)\b/i,
  complexite: /\b(complexe|compliqué|usine à gaz|trop de fonctions|courbe d'apprentissage|complex|complicated|bloated|overkill|learning curve|confusing)\b/i,
  lenteur: /\b(lent|lenteur|rame|slow|laggy|lag|sluggish|takes forever)\b/i,
  mobile: /\b(app mobile|mobile app|sur mobile|on mobile|iphone|android)\b/i,
  hors_ligne: /\b(hors ligne|offline)\b/i,
  fiabilite: /\b(bug|bugs|plante|crash|down|panne|perd mes données|lost data)\b/i,
  support: /\b(support|service client|customer service)\b/i,
}

const URGENCE_HAUTE = /\b(asap|urgent|dès demain|this week|cette semaine|avant (la fin|lundi|janvier)|deadline|renouvellement|renewal|trial ends|fin d'essai|migrer maintenant)\b/i
const RECHERCHE = /\b(alternative|alternatives|remplacer|replace|switch(ing)?|migrer|migrate|quitter|leaving|moving away|cherche un outil|looking for (a|an)? ?(tool|app)|recommend|recommandez|que me conseillez)\b/i

const MOTS_FR = /\b(le|la|les|des|une|est|pour|avec|mais|nous|je|trop|équipe)\b/gi
const MOTS_EN = /\b(the|and|is|for|with|but|we|my|too|team|our)\b/gi

/** Langue grossière : fr ou en, selon les mots outils les plus fréquents. */
export function langueDe(texte) {
  const fr = (texte.match(MOTS_FR) ?? []).length
  const en = (texte.match(MOTS_EN) ?? []).length
  if (fr === 0 && en === 0) return 'inconnue'
  return fr >= en ? 'fr' : 'en'
}

/** Taille d'équipe : un nombre explicite (« équipe de 12 », « 30 people ») ou une tranche. */
export function tailleEquipeDe(texte) {
  const m = texte.match(/\b(\d{1,4})\s*(personnes|people|users|utilisateurs|seats|membres|members|salariés|employees|devs?)\b/i)
    ?? texte.match(/\b(?:équipe|team) of (\d{1,4})\b/i)
    ?? texte.match(/\béquipe de (\d{1,4})\b/i)
  if (m) {
    const n = Number(m[1])
    return { nombre: n, tranche: n <= 1 ? 'solo' : n <= 10 ? '2-10' : n <= 50 ? '11-50' : '51+' }
  }
  if (/\b(freelance|solo|seul|just me|personal use|usage perso)\b/i.test(texte)) return { nombre: 1, tranche: 'solo' }
  if (/\b(équipe|team|startup|agence|agency|company|entreprise|boîte)\b/i.test(texte)) return { nombre: null, tranche: 'equipe' }
  return { nombre: null, tranche: 'inconnue' }
}

/** Trie un signal brut selon la grille : outil quitté, plaintes, taille, langue, urgence. */
export function trier(signal) {
  const texte = `${signal.titre ?? ''}\n${signal.texte ?? ''}`
  const outils = Object.entries(OUTILS).filter(([, re]) => re.test(texte)).map(([o]) => o)
  const plaintes = Object.entries(PLAINTES).filter(([, re]) => re.test(texte)).map(([p]) => p)
  const cherche = RECHERCHE.test(texte)
  const urgence = URGENCE_HAUTE.test(texte) ? 'haute' : cherche ? 'moyenne' : 'basse'
  return {
    outil_quitte: outils[0] ?? null,
    outils_cites: outils,
    plaintes,
    cherche_alternative: cherche,
    taille_equipe: tailleEquipeDe(texte),
    langue: langueDe(texte),
    urgence,
  }
}
