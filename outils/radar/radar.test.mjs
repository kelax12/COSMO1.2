import { describe, it, expect, vi } from 'vitest'
import { readFileSync, mkdtempSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { trier, langueDe, tailleEquipeDe } from './grille.mjs'
import { scorer } from './score.mjs'
import { enrichir, lireMeta, domaineDeMail } from './enrichir.mjs'
import { construireTop, lireSignaux, principal } from './radar.mjs'

const exemple = JSON.parse(readFileSync(join(import.meta.dirname, 'exemple-signaux.json'), 'utf8'))

describe('grille', () => {
  it('lit outil, plaintes, taille, langue, urgence', () => {
    const t = trier({ texte: 'Notion est trop cher pour notre équipe de 12 personnes, je cherche une alternative avant le renouvellement.' })
    expect(t.outil_quitte).toBe('notion')
    expect(t.plaintes).toContain('prix')
    expect(t.taille_equipe).toEqual({ nombre: 12, tranche: '11-50' })
    expect(t.langue).toBe('fr')
    expect(t.urgence).toBe('haute')
  })
  it('langue en, solo, sans urgence', () => {
    expect(langueDe('the app is slow for my team')).toBe('en')
    expect(tailleEquipeDe('freelance here')).toEqual({ nombre: 1, tranche: 'solo' })
    expect(trier({ texte: 'Trello is fine' }).urgence).toBe('basse')
  })
})

describe('score', () => {
  it('1 sans douleur, 5 pour alternative + équipe', () => {
    expect(scorer(trier({ texte: 'I love Notion' })).valeur).toBe(1)
    expect(scorer(trier({ texte: 'ClickUp is slow, looking for a tool to replace it for our team of 8' })).valeur).toBe(5)
  })
  it('4 sans urgence ni équipe ni mail pro, 5 avec mail pro', () => {
    const tri = trier({ texte: 'Asana trop cher, je veux migrer' })
    expect(scorer(tri).valeur).toBe(4)
    expect(scorer(tri, { mail_pro: true }).valeur).toBe(5)
  })
})

describe('enrichissement', () => {
  it('mail pro → site déduit ; mail perso → pas de site', async () => {
    const pro = await enrichir({ auteur: { email: 'a@acme.test' } }, trier({ texte: '' }))
    expect(pro).toMatchObject({ mail_pro: true, site: 'https://acme.test', domaine: 'acme.test' })
    const perso = await enrichir({ auteur: { email: 'a@gmail.com' } }, trier({ texte: '' }))
    expect(perso).toMatchObject({ mail_pro: false, site: null })
    expect(domaineDeMail('x')).toBeNull()
  })
  it('refuse LinkedIn et X, même en --web', async () => {
    const f = vi.fn()
    const e = await enrichir({ auteur: { site: 'https://www.linkedin.com/in/x' } }, trier({ texte: '' }), { web: true, fetch: f })
    expect(e.site).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })
  it('--web lit titre et description de la page publique', async () => {
    const html = '<title>Studio Fictif</title><meta name="description" content="Agence de design">'
    const f = vi.fn(async () => ({ ok: true, text: async () => html }))
    const e = await enrichir({ auteur: { site: 'https://studio.test' } }, trier({ texte: '' }), { web: true, fetch: f })
    expect(f).toHaveBeenCalledOnce()
    expect(e.secteur).toBe('agence')
    expect(lireMeta(html).titre).toBe('Studio Fictif')
  })
})

describe('top du jour', () => {
  it('trie le jeu fictif, écarte les scores 1 et borne à max', async () => {
    const top = await construireTop(lireSignaux(exemple), { maintenant: new Date('2026-11-29T06:00:00Z') })
    expect(top.total_signaux).toBe(7)
    expect(top.prospects.map((p) => p.id)).not.toContain('ex-5')
    const scores = top.prospects.map((p) => p.score.valeur)
    expect(scores).toEqual([...scores].sort((a, b) => b - a))
    expect(top.prospects[0].score.valeur).toBe(5)
    expect(top.sous_le_minimum).toBe(true)
    expect((await construireTop(lireSignaux(exemple), { max: 2 })).prospects).toHaveLength(2)
  })
  it('refuse une entrée qui n\'est pas une liste', () => {
    expect(() => lireSignaux({})).toThrow()
  })
  it('écrit top-AAAA-MM-JJ.json dans le dossier de sortie', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'radar-'))
    const { fichier } = await principal(['--entree', join(import.meta.dirname, 'exemple-signaux.json'), '--sortie', dir])
    expect(readdirSync(dir)).toHaveLength(1)
    expect(JSON.parse(readFileSync(fichier, 'utf8')).version).toBe(1)
  })
})
