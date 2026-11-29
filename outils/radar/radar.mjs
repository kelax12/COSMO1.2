// Radar, étapes B et C : signaux JSON → top du jour trié et complété (JSON).
// Usage : node outils/radar/radar.mjs --entree signaux.json [--sortie <dossier>] [--max 20] [--min 10] [--web]
// Sortie par défaut : <ancêtre contenant prive/>/prive/radar/top-AAAA-MM-JJ.json (jamais dans le dépôt).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { trier } from './grille.mjs'
import { scorer, comparer } from './score.mjs'
import { enrichir } from './enrichir.mjs'

/** Lit les signaux : un tableau, ou `{ signaux: [...] }`. Écarte les entrées sans id ni texte. */
export function lireSignaux(json) {
  const brut = Array.isArray(json) ? json : json?.signaux
  if (!Array.isArray(brut)) throw new Error('entrée invalide : tableau ou { signaux: [...] } attendu')
  return brut.filter((s) => s && typeof s.id === 'string' && typeof s.texte === 'string')
}

/** Déduplique par id, puis par auteur+outil (un même mécontent cité deux fois compte une fois). */
function dedupliquer(prospects) {
  const vus = new Set()
  return prospects.filter((p) => {
    const auteur = p.auteur?.email ?? p.auteur?.pseudo ?? p.id
    const cle = `${auteur}|${p.tri.outil_quitte}`
    if (vus.has(p.id) || vus.has(cle)) return false
    vus.add(p.id); vus.add(cle)
    return true
  })
}

/**
 * Trie, enrichit, score et garde le top. Les scores 1 ne sont jamais retenus ;
 * `max` borne le top, `min` n'est qu'un indicateur (`sous_le_minimum`).
 */
export async function construireTop(signaux, { max = 20, min = 10, web = false, fetch: f, maintenant = new Date() } = {}) {
  const prospects = []
  for (const s of signaux) {
    const tri = trier(s)
    const enrichissement = await enrichir(s, tri, { web, fetch: f })
    prospects.push({ ...s, tri, enrichissement, score: scorer(tri, enrichissement) })
  }
  const retenus = dedupliquer(prospects.filter((p) => p.score.valeur >= 2).sort(comparer)).slice(0, max)
  return {
    version: 1,
    date: maintenant.toISOString().slice(0, 10),
    genere_le: maintenant.toISOString(),
    total_signaux: signaux.length,
    retenus: retenus.length,
    sous_le_minimum: retenus.length < min,
    prospects: retenus.map((p, i) => ({ rang: i + 1, ...p })),
  }
}

export function dossierPriveParDefaut(depart = process.cwd()) {
  for (let d = resolve(depart); ; d = dirname(d)) {
    if (existsSync(join(d, 'prive'))) return join(d, 'prive', 'radar')
    if (dirname(d) === d) return null
  }
}

function arg(argv, nom) {
  const i = argv.indexOf(nom)
  return i >= 0 ? argv[i + 1] : undefined
}

export async function principal(argv) {
  const entree = arg(argv, '--entree')
  if (!entree) throw new Error('--entree <fichier.json> requis')
  const sortie = arg(argv, '--sortie') ?? process.env.RADAR_SORTIE ?? dossierPriveParDefaut()
  if (!sortie) throw new Error('aucun dossier prive/ trouvé : passer --sortie')
  const top = await construireTop(lireSignaux(JSON.parse(readFileSync(entree, 'utf8'))), {
    max: Number(arg(argv, '--max') ?? 20),
    min: Number(arg(argv, '--min') ?? 10),
    web: argv.includes('--web'),
    fetch: globalThis.fetch,
  })
  mkdirSync(sortie, { recursive: true })
  const fichier = join(sortie, `top-${top.date}.json`)
  writeFileSync(fichier, JSON.stringify(top, null, 2))
  return { fichier, top }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  principal(process.argv.slice(2)).then(({ fichier, top }) => {
    console.log(`${top.retenus}/${top.total_signaux} prospects retenus → ${fichier}`)
    for (const p of top.prospects) console.log(`#${p.rang} [${p.score.valeur}] ${p.tri.outil_quitte ?? '?'} · ${p.enrichissement.contact ?? p.id} · ${p.score.raisons.join(' ; ')}`)
  }).catch((e) => { console.error(e.message); process.exit(1) })
}
