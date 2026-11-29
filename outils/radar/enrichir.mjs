// Radar, étape C : infos complémentaires PUBLIQUES seulement.
// ❌ Aucune aspiration de LinkedIn ni de X : ces domaines sont refusés même en `--web`.
// Sources : les champs du signal, et en option (`--web`) la page d'accueil publique du site.

export const MAILS_PERSO = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.fr', 'hotmail.com', 'hotmail.fr', 'outlook.com', 'outlook.fr', 'live.com', 'live.fr', 'icloud.com', 'me.com', 'proton.me', 'protonmail.com', 'orange.fr', 'free.fr', 'sfr.fr', 'laposte.net', 'wanadoo.fr', 'gmx.com', 'gmx.fr'])
export const DOMAINES_INTERDITS = /(^|\.)(linkedin\.com|x\.com|twitter\.com)$/i

const SECTEURS = {
  agence: /\b(agence|agency|studio|marketing|communication|design)\b/i,
  tech: /\b(saas|startup|dev|développeur|developer|logiciel|software|tech)\b/i,
  conseil: /\b(conseil|consulting|consultant|cabinet)\b/i,
  education: /\b(école|université|étudiant|school|university|student|bde|junior entreprise)\b/i,
  sante: /\b(santé|clinique|médical|health|clinic)\b/i,
  ecommerce: /\b(e-?commerce|boutique|shop|retail)\b/i,
  association: /\b(association|asso|ong|ngo|nonprofit)\b/i,
}

export function domaineDeMail(email) {
  const m = /@([^@\s>]+)$/.exec(String(email ?? '').trim().toLowerCase())
  return m ? m[1] : null
}

export function domaineDeUrl(url) {
  try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase() } catch { return null }
}

export function secteurDe(texte) {
  for (const [s, re] of Object.entries(SECTEURS)) if (re.test(texte)) return s
  return null
}

/** Titre et description d'une page HTML publique (pour deviner le secteur). */
export function lireMeta(html) {
  const titre = /<title[^>]*>([^<]{0,200})<\/title>/i.exec(html)?.[1]?.trim() ?? null
  const description = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']{0,400})["']/i.exec(html)?.[1]?.trim() ?? null
  return { titre, description }
}

/**
 * Enrichit un signal trié. `options.fetch` (injecté) n'est appelé qu'avec `options.web`,
 * sur la page d'accueil du site, jamais sur un domaine interdit.
 */
export async function enrichir(signal, tri, options = {}) {
  const a = signal.auteur ?? {}
  const domaineMail = domaineDeMail(a.email)
  const mailPro = Boolean(domaineMail && !MAILS_PERSO.has(domaineMail))
  let site = a.site ?? (mailPro ? `https://${domaineMail}` : null)
  if (site && DOMAINES_INTERDITS.test(domaineDeUrl(site) ?? '')) site = null
  const domaine = site ? domaineDeUrl(site) : null

  let meta = null
  if (options.web && site && options.fetch) {
    try {
      const r = await options.fetch(site, { redirect: 'follow', signal: AbortSignal.timeout(8000) })
      if (r.ok) meta = lireMeta((await r.text()).slice(0, 200_000))
    } catch { /* site injoignable : on garde le reste */ }
  }

  const corpus = [a.bio, a.entreprise, signal.texte, meta?.titre, meta?.description].filter(Boolean).join('\n')
  return {
    site,
    domaine,
    mail_pro: mailPro,
    inscrit_cosmo: signal.source === 'cosmo-inscrit',
    entreprise: a.entreprise ?? meta?.titre ?? null,
    secteur: secteurDe(corpus),
    taille: tri.taille_equipe.tranche,
    contact: a.nom ?? a.pseudo ?? null,
    canal_public: signal.source === 'cosmo-inscrit'
      ? { type: 'email', valeur: a.email ?? null }
      : { type: signal.source ?? 'inconnu', valeur: signal.url ?? null },
    meta_site: meta,
  }
}
