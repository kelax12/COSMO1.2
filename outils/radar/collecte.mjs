#!/usr/bin/env node
// Radar de prospection v1 : collecte quotidienne de signaux d'intention, sources gratuites.
//
//   node outils/radar/collecte.mjs            collecte, deduplique, ecrit la liste du jour
//   node outils/radar/collecte.mjs --sec      n'ecrit rien (essai)
//
// Sorties HORS depot (depot PUBLIC, ADR 0008) : <checkout principal>/prive/radar/, ou $RADAR_SORTIE.
// Etape A : collecte seule, aucun envoi. Le tri et le score (B, C) : radar.mjs --entree signaux-AAAA-MM-JJ.json.
// Sources : API officielle de Reddit (inactive sans accord de Reddit, voir LISEZMOI.md), API Algolia de Hacker News, flux RSS Maddyness (levees de fonds).
// Inscrits a mail pro et visiteurs non convertis : non branches, voir LISEZMOI.md.

import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import cfg from './phrases.json' with { type: 'json' }
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ICI = dirname(fileURLToPath(import.meta.url))
const UA = 'radar-veille/1.0 (lecture API et flux publics)'
const FENETRE_JOURS = 7
const OUBLI_JOURS = 60

const attendre = (ms) => new Promise((r) => setTimeout(r, ms))

export function dossierSortie() {
  if (process.env.RADAR_SORTIE) return resolve(process.env.RADAR_SORTIE)
  const commun = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ICI })
    .toString()
    .trim()
  return join(dirname(commun), 'prive', 'radar')
}

export function decoder(s = '') {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function balise(bloc, nom) {
  const m = bloc.match(new RegExp(`<${nom}[^>]*>([\\s\\S]*?)</${nom}>`))
  return m ? m[1] : ''
}

/** Lit un flux Atom (Reddit) ou RSS 2 (Maddyness). */
export function lireFlux(xml) {
  const atom = xml.includes('<entry')
  const blocs = xml.split(atom ? '<entry' : '<item').slice(1)
  return blocs.map((b) => {
    const lien = atom ? (b.match(/<link[^>]*href="([^"]+)"/) || [])[1] || '' : decoder(balise(b, 'link'))
    return {
      titre: decoder(balise(b, 'title')),
      lien,
      date: decoder(balise(b, atom ? 'updated' : 'pubDate')),
      extrait: decoder(balise(b, atom ? 'content' : 'description')).slice(0, 2000),
      pseudo: decoder(balise(b, atom ? 'name' : 'dc:creator')),
    }
  })
}

export function cle(url) {
  try {
    const u = new URL(url)
    return (u.hostname.replace(/^(www|old)\./, '') + u.pathname.replace(/\/$/, '') + (u.searchParams.has('id') ? `?id=${u.searchParams.get('id')}` : '')).toLowerCase()
  } catch {
    return url
  }
}

async function obtenir(url, essais = 2) {
  for (let i = 0; i <= essais; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } })
    if (r.status === 429 && i < essais) { await attendre(30000 * (i + 1)); continue }
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return r.text()
  }
  throw new Error('HTTP 429')
}

/** Identifiants de l'app Reddit d'Axel (type « script ») : variables d'environnement seules,
 *  posees par prive/radar/lancer-radar.cmd depuis prive/radar/reddit.env. Jamais dans le depot. */
export function identifiantsReddit() {
  const { REDDIT_CLIENT_ID: id, REDDIT_CLIENT_SECRET: secret } = process.env
  return id && secret ? { id, secret } : null
}

/** Le message contient-il la phrase cherchee (insensible a la casse) ? Ecarte les resultats hors sujet. */
export function contientPhrase(s, phrase) {
  return `${s.titre} ${s.extrait}`.toLowerCase().includes(phrase.toLowerCase())
}

/** Signal depuis un objet de l'API Reddit (t3 post ou t1 commentaire). */
export function depuisApiReddit(d) {
  return {
    titre: decoder(d.title || d.link_title || ''),
    lien: `https://www.reddit.com${d.permalink}`,
    date: new Date(d.created_utc * 1000).toISOString(),
    extrait: decoder(d.selftext || d.body || '').slice(0, 2000),
    pseudo: d.author,
    sub: d.subreddit,
  }
}

const UA_API = 'script:cosmo-radar:1.1 (lecture de la recherche publique, app OAuth du proprietaire)'

async function jetonReddit({ id, secret }) {
  const r = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': UA_API,
    },
    body: 'grant_type=client_credentials',
  })
  if (!r.ok) throw new Error(`jeton HTTP ${r.status}`)
  return (await r.json()).access_token
}

/** Recherche par l'API officielle (OAuth app-only) : 100 requetes/min autorisees, on en fait une par seconde. */
async function redditApi(phrases, ids, erreurs) {
  const out = []
  let jeton
  try { jeton = await jetonReddit(ids) } catch (err) { erreurs.push(`reddit api : ${err.message}`); return out }
  for (const p of phrases) {
    const url = `https://oauth.reddit.com/search?q=${encodeURIComponent(`"${p.q}"`)}&sort=new&t=week&limit=50&raw_json=1`
    try {
      const r = await fetch(url, { headers: { Authorization: `Bearer ${jeton}`, 'User-Agent': UA_API } })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const { data } = await r.json()
      for (const c of data?.children || []) {
        const s = depuisApiReddit(c.data)
        if (contientPhrase(s, p.q)) out.push({ source: 'reddit', phrase: p.q, outil: p.outil, ...s })
      }
    } catch (err) {
      erreurs.push(`reddit « ${p.q} » : ${err.message}`)
    }
    await attendre(1000)
  }
  return out
}

/** Nom d'outil, casse stricte : « Notion » n'est pas « a notion of », « Asana » pas une posture de yoga. */
const NOMS = {
  Notion: /\bNotion\b/, ClickUp: /\bClick[Uu]p\b/, Asana: /\bAsana\b/, Monday: /\b[Mm]onday\.[a-z]+\b/,
  Trello: /\b[Tt]rello\b/, Jira: /\b(Jira|JIRA)\b/, Todoist: /\b[Tt]odoist\b/, Basecamp: /\bBasecamp\b/, Linear: /\bLinear(\.app)\b/,
}
const DOULEUR = /\b(alternatives? (to|for)|instead of|replac(e|ed|ing)|switch(ed|ing)? (from|away|off)|mov(ed|ing) (away|off)|leaving|ditch(ed|ing)?|migrat(e|ed|ing) (from|off|away)|too (expensive|complex|complicated|slow|limited|bloated|much)|overkill|bloated|per[- ]seat|sluggish|hate|frustrat(ed|ing)|painful|unusable|alternative à|remplacer|quitter|trop (cher|complexe|compliqué|lent)|usine à gaz)\b/i

/** Premiere phrase qui nomme l'outil ET exprime une plainte ou un depart, sinon ''. */
export function passagePlainte(texte, outil) {
  const nom = NOMS[outil]
  if (!nom) return ''
  return texte.split(/(?<=[.!?])\s+|\n+/).find((ph) => nom.test(ph) && DOULEUR.test(ph))?.trim().slice(0, 400) ?? ''
}

/** Hacker News par nom d'outil : l'API filtre le nom, passagePlainte filtre l'intention. */
async function hackerNews(erreurs) {
  const depuis = Math.floor(Date.now() / 1000) - FENETRE_JOURS * 86400
  const out = []
  for (const outil of Object.keys(NOMS)) {
    const q = outil === 'Monday' ? 'monday.com' : outil
    const url = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(`"${q}"`)}&advancedSyntax=true&typoTolerance=false&tags=(story,comment)&numericFilters=created_at_i>${depuis}&hitsPerPage=1000`
    try {
      const { hits = [] } = JSON.parse(await obtenir(url))
      for (const h of hits) {
        const titre = decoder(h.title || h.story_title || '')
        const extrait = decoder(h.comment_text || h.story_text || '').slice(0, 2000)
        const passage = passagePlainte(h.title ? `${titre}\n${extrait}` : extrait, outil)
        if (!passage) continue
        out.push({
          source: 'hn', phrase: '', outil, titre, passage, extrait,
          lien: `https://news.ycombinator.com/item?id=${h.objectID}`, date: h.created_at, pseudo: h.author,
        })
      }
    } catch (err) {
      erreurs.push(`hn « ${outil} » : ${err.message}`)
    }
    await attendre(1000)
  }
  return out
}

async function levees(cfg, erreurs) {
  try {
    const items = lireFlux(await obtenir(cfg.flux))
    return items
      .filter((e) => cfg.motsCles.some((m) => `${e.titre} ${e.extrait}`.toLowerCase().includes(m)))
      .map((e) => ({ source: 'levees', phrase: '', outil: '', ...e }))
  } catch (err) {
    erreurs.push(`levees : ${err.message}`)
    return []
  }
}

/** Retire les doublons du jour et ceux deja vus lors d'un passage precedent. */
export function dedupliquer(signaux, vus) {
  const jour = new Map()
  for (const s of signaux) {
    const k = cle(s.lien)
    if (!k || vus[k]) continue
    const deja = jour.get(k)
    if (deja) { if (s.phrase && !deja.phrases.includes(s.phrase)) deja.phrases.push(s.phrase); continue }
    const { phrase, ...reste } = s
    jour.set(k, { ...reste, cle: k, phrases: phrase ? [phrase] : [] })
  }
  return [...jour.values()]
}

/** Signal au format d'entree du tri (FORMAT.md) ; garde les champs de collecte. Idempotent. */
export function versFormat(s) {
  return {
    ...s,
    id: s.cle,
    url: s.lien,
    texte: [s.titre, s.extrait].filter(Boolean).join('\n'),
    auteur: s.pseudo ? { pseudo: s.pseudo } : undefined,
  }
}

function enMarkdown(date, liste, erreurs) {
  const groupes = { reddit: 'Reddit', hn: 'Hacker News', levees: 'Levées de fonds (France)' }
  const l = [`# Radar du ${date}`, '', `${liste.length} signaux nouveaux. Collecte seule : rien n'a été envoyé.`, '']
  for (const [src, nom] of Object.entries(groupes)) {
    const g = liste.filter((s) => s.source === src)
    l.push(`## ${nom} (${g.length})`, '')
    for (const s of g) {
      l.push(`- [${s.titre || '(commentaire)'}](${s.lien})${s.outil ? ` · ${s.outil}` : ''}${s.phrases.length ? ` · « ${s.phrases.join(' », « ')} »` : ''}`)
      if (s.extrait) l.push(`  > ${s.extrait.slice(0, 280)}`)
    }
    l.push('')
  }
  l.push('## Non branché', '', '- Inscrits à mail pro, visiteurs non convertis : en attente d\'un accès en lecture propre (voir LISEZMOI.md).', '')
  if (erreurs.length) l.push('## Erreurs de collecte', '', ...erreurs.map((e) => `- ${e}`), '')
  return l.join('\n')
}

async function principal() {
  const sec = process.argv.includes('--sec')
  const sortie = dossierSortie()
  const cheminVus = join(sortie, 'vus.json')
  let vus = {}
  try { vus = JSON.parse(readFileSync(cheminVus, 'utf8')) } catch { vus = {} }

  const erreurs = []
  const [hn, lv] = await Promise.all([hackerNews(erreurs), levees(cfg.levees, erreurs)])
  const ids = identifiantsReddit()
  const rd = ids ? await redditApi(cfg.phrases, ids, erreurs) : []
  const liste = dedupliquer([...rd, ...hn, ...lv], vus)

  const date = new Date().toISOString().slice(0, 10)
  console.log(`${liste.length} signaux nouveaux (reddit ${rd.length}, hn ${hn.length}, levees ${lv.length} bruts), ${erreurs.length} erreurs`)
  if (sec) return
  mkdirSync(sortie, { recursive: true })
  const limite = Date.now() - OUBLI_JOURS * 86400000
  for (const [k, t] of Object.entries(vus)) if (t < limite) delete vus[k]
  for (const s of liste) vus[s.cle] = Date.now()
  // Second passage du jour : on ajoute au fichier du jour au lieu de l'ecraser.
  const cheminJour = join(sortie, `signaux-${date}.json`)
  try { liste.unshift(...JSON.parse(readFileSync(cheminJour, 'utf8')).signaux) } catch { /* fichier illisible : on repart du passage courant */ }
  writeFileSync(join(sortie, `signaux-${date}.json`), JSON.stringify({ date, erreurs, signaux: liste.map(versFormat) }, null, 2))
  writeFileSync(join(sortie, `${date}.md`), enMarkdown(date, liste, erreurs))
  writeFileSync(cheminVus, JSON.stringify(vus))
  console.log(`Ecrit : ${join(sortie, `${date}.md`)}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((e) => { console.error(e); process.exit(1) })
}
