// @vitest-environment jsdom
// ═══════════════════════════════════════════════════════════════════
// Garde · les promesses de la landing ont une preuve (UI-PATTERNS.md, AM-4).
//
// Lit le manifeste `__test__/landing-promises.manifest.ts` (données de test,
// hors du scan des chaînes en dur : ce ne sont pas des textes affichés) et le confronte :
//   1. au texte réellement publié (catalogues, SEO, cas d'usage, prérendu) ;
//   2. au code (chaque preuve : fichier + motif) ;
//   3. à des mesures (jeu de démo, droits, grille de paliers, remise annuelle).
//
// Et il balaie TOUS les chiffres de ces surfaces : un chiffre qu'aucune
// promesse n'autorise à cette clé fait échouer le test.
//
// Les surfaces sont lues comme du TEXTE (le prérendu est un script Node : on
// n'exécute pas le build statique).
// ═══════════════════════════════════════════════════════════════════
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ABOUT_CONTENT } from '../../../prerender/content/about.ts';
import { ENTREPRISE_CONTENT } from '../../../prerender/content/entreprise.ts';
import { GUIDE_CONTENT } from '../../../prerender/content/guide.ts';
import { HOME_FR, HOME_EN, HOME_HR } from '../../../prerender/content/home.ts';
import { LOGIN_CONTENT, SIGNUP_CONTENT } from '../../../prerender/content/short-pages.ts';
import { GATED_PROMISES } from '@/pages/landing/__test__/landing-promises.gates';
import { LANDING_PROMISES, type LandingPromise, type PromiseProof } from '@/pages/landing/__test__/landing-promises.manifest';
import {
  ENTERPRISE_PRICING_TIERS,
  ENTERPRISE_YEARLY_DISCOUNT,
  ORG_FREE_SEATS,
} from '@/modules/billing/premium-config';
import { ORG_PERMISSION_KEYS } from '@/modules/organizations/permissions';
import { LocalStorageTasksRepository } from '@/modules/tasks/local.repository';
import { LocalStorageHabitsRepository } from '@/modules/habits/local.repository';
import { LocalStorageEventsRepository } from '@/modules/events/local.repository';
import { LocalStorageOKRsRepository } from '@/modules/okrs/local.repository';
import { LocalStorageOrganizationsRepository, DEMO_ORG_ID } from '@/modules/organizations/local.repository';

const ROOT = process.cwd();
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf-8');

// ─── Chiffres : écrits en chiffres ou en lettres, fr et en ──────────
const WORDS: Record<string, string> = {
  deux: '2', two: '2', twice: '2', trois: '3', three: '3', quatre: '4', four: '4', cinq: '5', five: '5',
  six: '6', sept: '7', seven: '7', huit: '8', eight: '8', neuf: '9', nine: '9', dix: '10', ten: '10',
  onze: '11', eleven: '11', douze: '12', twelve: '12', treize: '13', thirteen: '13',
  quinze: '15', quinzaine: '15', fifteen: '15', vingt: '20', twenty: '20', trente: '30', thirty: '30',
  quarante: '40', forty: '40', cinquante: '50', fifty: '50', cent: '100', hundred: '100',
};
const WORD_RE = new RegExp(`\\b(${Object.keys(WORDS).join('|')})\\b`, 'gi');

/** Chiffres normalisés d'un texte, dans l'ordre. Années et numéros de section ignorés. */
export function figuresOf(text: string): string[] {
  const t = text.replace(/^\/\/ \d\d ·/, '').replace(/\b20\d\d\b/g, ' ');
  const out: string[] = [];
  for (const m of t.matchAll(/\d+(?:[.,]\d+)?/g)) out.push(m[0]);
  for (const m of t.matchAll(WORD_RE)) out.push(WORDS[m[1].toLowerCase()]);
  for (const _m of t.matchAll(/\b(un an|one year)\b|(?<=for )a year\b/gi)) out.push('1an');
  return out;
}

// ─── Surfaces de texte ──────────────────────────────────────────────
interface Surface {
  fr: string;
  en?: string;
}

function flatten(o: unknown, prefix: string, out: Map<string, string>): void {
  if (typeof o === 'string') out.set(prefix, o);
  else if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  }
}

function catalog(locale: string, file: string, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  flatten(JSON.parse(read(`src/locales/${locale}/${file}.json`)), prefix, out);
  return out;
}

/** Les pages dont le corps est écrit en dur dans le prérendu (`prerender/content/`), par chemin. */
const PAGES_DU_PRERENDU: Record<string, { fr?: string; en?: string }> = {
  '/guide': GUIDE_CONTENT,
  '/signup': SIGNUP_CONTENT,
  '/login': LOGIN_CONTENT,
  '/a-propos': ABOUT_CONTENT,
  '/entreprise-presentation': ENTREPRISE_CONTENT,
};

/** Ces pages, balisage retiré, découpées par chemin puis par langue. */
export function prerenderPages(
  contenus: Record<string, { fr?: string; en?: string }> = PAGES_DU_PRERENDU,
): Map<string, { fr: string; en: string }> {
  const pages = new Map<string, { fr: string; en: string }>();
  for (const [path, c] of Object.entries(contenus)) {
    if (typeof c.fr !== 'string' || typeof c.en !== 'string') {
      throw new Error(`prérendu ${path} : gabarit fr ou en absent, la garde ne sait plus le lire`);
    }
    pages.set(`prerender:${path}`, { fr: c.fr.replace(/<[^>]+>/g, ' '), en: c.en.replace(/<[^>]+>/g, ' ') });
  }
  return pages;
}

async function loadSurfaces(): Promise<Map<string, Surface>> {
  const s = new Map<string, Surface>();
  for (const file of ['landing', 'landingEnterprise']) {
    const en = catalog('en', file);
    for (const [k, v] of catalog('fr', file)) s.set(k, { fr: v, en: en.get(k) });
  }
  const seoEn = catalog('en', 'seo', 'seo');
  for (const [k, v] of catalog('fr', 'seo', 'seo')) s.set(k, { fr: v, en: seoEn.get(k) });

  const mod = (await import(pathToFileURL(join(ROOT, 'src/content/use-cases.mjs')).href)) as {
    USE_CASES: { routeId: string; locales: Record<string, Record<string, unknown>> }[];
  };
  for (const u of mod.USE_CASES) {
    const fr = new Map<string, string>();
    const en = new Map<string, string>();
    flatten(u.locales.fr, `usecase.${u.routeId}`, fr);
    if (u.locales.en) flatten(u.locales.en, `usecase.${u.routeId}`, en);
    for (const [k, v] of fr) s.set(k, { fr: v, en: en.get(k) });
  }
  for (const [k, v] of prerenderPages()) s.set(k, v);
  return s;
}

const matchesKey = (pattern: string, key: string): boolean =>
  pattern.endsWith('*') ? key.startsWith(pattern.slice(0, -1)) : pattern === key;

/** Les chiffres de ces clés ne sont pas des textes à parité mot pour mot (cas d'usage : prose longue). */
const multiset = (xs: string[]): string => [...xs].sort().join(',');

// ─── Preuves ────────────────────────────────────────────────────────
export function proofFailure(p: PromiseProof, reader: (rel: string) => string | null): string | null {
  const text = reader(p.file);
  if (text === null) return `${p.file} : fichier absent`;
  if (p.has !== undefined && !text.includes(p.has)) return `${p.file} : ne contient plus « ${p.has} »`;
  if (p.re !== undefined && !new RegExp(p.re, 'm').test(text)) return `${p.file} : motif /${p.re}/ introuvable`;
  if (p.lacks !== undefined && text.includes(p.lacks)) return `${p.file} : contient « ${p.lacks} », interdit`;
  if (p.flagOn !== undefined && !new RegExp(`^(export )?const ${p.flagOn}\\b[^=]*= true;`, 'm').test(text))
    return `${p.file} : le drapeau ${p.flagOn} n’est pas actif`;
  if (p.visibleSection !== undefined) {
    const def = new RegExp(`\\{ id: '${p.visibleSection}',[^}]*\\}`).exec(text)?.[0];
    if (!def) return `${p.file} : section ${p.visibleSection} introuvable`;
    if (/hidden:\s*true/.test(def)) return `${p.file} : section ${p.visibleSection} masquée`;
  }
  return null;
}
const fsReader = (rel: string): string | null => (existsSync(join(ROOT, rel)) ? read(rel) : null);

const surfaces = await loadSurfaces();

describe('manifeste des promesses de la landing', () => {
  it('identifiants uniques, et toute promesse a une ancre', () => {
    const ids = LANDING_PROMISES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of LANDING_PROMISES) expect(p.anchors.length, p.id).toBeGreaterThan(0);
  });

  it('une promesse produit ou limite a au moins une preuve ; les autres disent pourquoi non', () => {
    for (const p of LANDING_PROMISES) {
      if (p.kind === 'produit' || p.kind === 'limite') expect(p.proofs.length, p.id).toBeGreaterThan(0);
      else expect(p.reason, p.id).toBeTruthy();
    }
  });

  it('chaque ancre est toujours écrite dans le texte publié', () => {
    const manquantes: string[] = [];
    for (const p of LANDING_PROMISES) {
      for (const a of p.anchors) {
        const text = surfaces.get(a.key)?.fr;
        if (text === undefined) manquantes.push(`${p.id} : clé ${a.key} introuvable`);
        else if (!text.includes(a.includes)) manquantes.push(`${p.id} : « ${a.includes} » absent de ${a.key}`);
      }
    }
    expect(manquantes, 'texte modifié ou retiré : revoir la promesse dans le manifeste').toEqual([]);
  });

  it('chaque promesse tenue a toutes ses preuves dans le code', () => {
    const echecs: string[] = [];
    for (const p of LANDING_PROMISES.filter((x) => x.verdict !== 'fausse')) {
      for (const pr of p.proofs) {
        const f = proofFailure(pr, fsReader);
        if (f) echecs.push(`${p.id} → ${f}`);
      }
    }
    expect(echecs).toEqual([]);
  });
});

describe('chiffres de la landing', () => {
  it('tout chiffre écrit est autorisé, à cette clé, par une promesse', () => {
    const interdits: string[] = [];
    for (const [key, surf] of surfaces) {
      for (const [lang, text] of [['fr', surf.fr], ['en', surf.en]] as const) {
        if (text === undefined) continue;
        for (const token of new Set(figuresOf(text))) {
          const ok = LANDING_PROMISES.some((p) => p.figures?.[token]?.some((pat) => matchesKey(pat, key)));
          if (!ok) interdits.push(`${key} [${lang}] : « ${token} » sans promesse`);
        }
      }
    }
    expect(interdits, 'chiffre nouveau : ajouter la promesse (et sa preuve) au manifeste').toEqual([]);
  });

  it('tout chiffre déclaré dans le manifeste est encore écrit à cette clé (rien d’obsolète)', () => {
    const obsoletes: string[] = [];
    for (const p of LANDING_PROMISES) {
      for (const [token, patterns] of Object.entries(p.figures ?? {})) {
        for (const pat of patterns) {
          const keys = [...surfaces.keys()].filter((k) => matchesKey(pat, k));
          const vu = keys.some((k) => {
            const s = surfaces.get(k)!;
            return figuresOf(s.fr).includes(token) || (s.en !== undefined && figuresOf(s.en).includes(token));
          });
          if (!vu) obsoletes.push(`${p.id} : « ${token} » n'est plus écrit à ${pat}`);
        }
      }
    }
    expect(obsoletes).toEqual([]);
  });

  it('le français et l’anglais portent les mêmes chiffres, clé par clé', () => {
    const ecarts: string[] = [];
    for (const [key, surf] of surfaces) {
      if (surf.en === undefined || key.startsWith('usecase.')) continue;
      const fr = multiset(figuresOf(surf.fr));
      const en = multiset(figuresOf(surf.en));
      if (fr !== en) ecarts.push(`${key} : fr [${fr}] ≠ en [${en}]`);
    }
    expect(ecarts).toEqual([]);
  });
});

describe('mesures : les chiffres de limite tiennent', () => {
  const fausse = (id: string): LandingPromise => LANDING_PROMISES.find((p) => p.id === id)!;

  it('le palier gratuit s’arrête à 5 membres, partout', () => {
    expect(ENTERPRISE_PRICING_TIERS[0]).toMatchObject({ key: 'free', maxMembers: 5, priceEurPerMonth: 0 });
    expect(ORG_FREE_SEATS).toBe(5);
  });

  it('la grille écrite dans le prérendu est celle des paliers', () => {
    const [fr, en] = ['fr', 'en'].map((l) => {
      const page = prerenderPages().get('prerender:/entreprise-presentation')!;
      const text = l === 'fr' ? page.fr : page.en;
      const i = text.search(l === 'fr' ? /gratuit jusqu'à/ : /free up to/);
      return multiset(figuresOf(text.slice(i, i + 220).split('</p>')[0].split(/\. /)[0]));
    });
    const attendu = multiset(
      ENTERPRISE_PRICING_TIERS.flatMap((t) => [t.minMembers, t.maxMembers, t.priceEurPerMonth])
        .filter((n) => n !== null && n !== 0)
        .map(String),
    );
    // Chaque borne et prix attendus sont écrits, ni plus ni moins (une borne sert deux fois).
    const dedoublonne = (s: string): string => [...new Set(s.split(','))].sort().join(',');
    expect(dedoublonne(fr)).toBe(dedoublonne(attendu));
    expect(dedoublonne(en)).toBe(dedoublonne(attendu));
  });

  it('« 70 € par mois pour dix personnes » est le palier t10', () => {
    const t10 = ENTERPRISE_PRICING_TIERS.find((t) => t.key === 't10')!;
    expect([t10.priceEurPerMonth, t10.maxMembers]).toEqual([70, 10]);
  });

  it('la remise annuelle écrite (25 %) est celle du produit', () => {
    expect(ENTERPRISE_YEARLY_DISCOUNT).toBe(0.25);
  });

  it('section « Plus » : onze fonctionnalités, ni dix ni douze', () => {
    for (const l of ['fr', 'en']) {
      const cards = [...catalog(l, 'landingEnterprise').keys()].filter((k) => /^enterprise\.more\.f\d+t$/.test(k));
      expect(cards, l).toHaveLength(11);
    }
  });

  it('démo : la promesse « 100 tâches, 100 habitudes, 150 événements, 8 OKR » est TOUJOURS fausse', async () => {
    localStorage.clear();
    const mesure = [
      (await new LocalStorageTasksRepository().getAll()).length,
      (await new LocalStorageHabitsRepository().fetchHabits()).length,
      (await new LocalStorageEventsRepository().getAll()).length,
      (await new LocalStorageOKRsRepository().getAll()).length,
    ];
    expect(fausse('demo-volume').verdict).toBe('fausse');
    expect(mesure, 'le jeu de démo a changé : rebasculer demo-volume').not.toEqual([100, 100, 150, 8]);
  });

  it('droits : « treize droits » est TOUJOURS faux', () => {
    expect(ORG_PERMISSION_KEYS.length).not.toBe(13);
  });

  it('démo entreprise : « six personnes » est TOUJOURS faux', async () => {
    localStorage.clear();
    const members = await new LocalStorageOrganizationsRepository().getMembers(DEMO_ORG_ID);
    expect(members.length).not.toBe(6);
  });

  it('chaque promesse fausse a un constat et une preuve du constat dans le code', () => {
    for (const p of LANDING_PROMISES.filter((x) => x.verdict === 'fausse')) {
      expect(p.constat, p.id).toBeTruthy();
      expect(p.proofs.length, p.id).toBeGreaterThan(0);
      for (const pr of p.proofs) expect(proofFailure(pr, fsReader), `${p.id} : le constat ne tient plus, rebasculer`).toBeNull();
    }
  });

  it('cliquet : le nombre de promesses fausses connues ne bouge qu’en le disant', () => {
    expect(LANDING_PROMISES.filter((p) => p.verdict === 'fausse').map((p) => p.id).sort()).toEqual([
      'demo-volume',
      'entreprise-demo-effectif',
      'habitudes-frequence',
      'usecase-equipes-organigramme',
    ]);
  });
});

/**
 * Les textes qui vendent le mode entreprise. Les pages cas d'usage n'y sont
 * pas : `usecase-equipes-organigramme` y déclare la dette connue.
 */
function textesEntreprise(): [string, string][] {
  const out: [string, string][] = [];
  const paragrapheEntreprise = (page: string): string =>
    page.split('\n').filter((l) => /href="[^"]*\/(entreprise-presentation|for-companies|za-tvrtke)"/.test(l)).join(' ');
  for (const l of ['fr', 'en', 'hr']) {
    for (const [k, v] of catalog(l, 'landingEnterprise')) out.push([`${l}:${k}`, v]);
    for (const [k, v] of catalog(l, 'landing')) if (/\.entreprise\./.test(k)) out.push([`${l}:${k}`, v]);
    for (const [k, v] of catalog(l, 'seo', 'seo')) if (k.startsWith('seo.enterprisePresentation')) out.push([`${l}:${k}`, v]);
  }
  for (const [l, html] of Object.entries(ENTREPRISE_CONTENT)) out.push([`${l}:prerender:entreprise`, String(html)]);
  for (const [l, html] of [['fr', HOME_FR], ['en', HOME_EN], ['hr', HOME_HR]]) {
    const paragraphe = paragrapheEntreprise(html);
    if (!paragraphe) throw new Error(`prérendu ${l} : paragraphe entreprise de l’accueil introuvable`);
    out.push([`${l}:prerender:home`, paragraphe]);
  }
  return out;
}

export function portesFranchies(textes: [string, string][], reader: (rel: string) => string | null = fsReader): string[] {
  const echecs: string[] = [];
  for (const porte of GATED_PROMISES) {
    const fermees = porte.proofs.map((p) => proofFailure(p, reader)).filter(Boolean);
    if (fermees.length === 0) continue;
    for (const [key, text] of textes) {
      const m = porte.pattern.exec(text);
      if (m) echecs.push(`${porte.id} : « ${m[0]} » à ${key} (${fermees[0]})`);
    }
  }
  return echecs;
}

describe('promesses conditionnées : rien de masqué n’est vendu', () => {
  it('une fonction masquée n’est citée par aucun texte du parcours entreprise', () => {
    const textes = textesEntreprise();
    expect(textes.length).toBeGreaterThan(300);
    expect(portesFranchies(textes)).toEqual([]);
  });

  it('TÉMOINS : les textes retirés échouent, et repasseraient si la fonction revenait', () => {
    const anciens: [string, string][] = [
      ['organigramme', 'Projets, OKR et rapports d\'activité, structurés par votre organigramme.'],
      ['droits-hierarchiques', 'restent invisibles pour sa hiérarchie'],
      ['automatisations', 'Les relances partent seules'],
      ['slack-webhooks', 'Slack reste au courant'],
      ['duplication-projet', 'Dupliquez un projet'],
      ['modeles-projet', 'Partez d\'un modèle de projet'],
      ['assistant-demarrage', 'Un assistant de démarrage'],
      ['statistiques', 'Les équipes portent projets, OKR et statistiques.'],
    ];
    expect(anciens.map(([id]) => id).sort()).toEqual(GATED_PROMISES.map((p) => p.id).sort());
    for (const [id, texte] of anciens) {
      expect(portesFranchies([['ancien', texte]]).map((e) => e.split(' :')[0]), id).toContain(id);
    }
    const toutOuvert = (rel: string): string =>
      rel.endsWith('org-sections.ts')
        ? "{ id: 'pyramid', } { id: 'stats', }"
        : 'const SHOW_AUTOMATIONS_INTEGRATIONS = true;\nconst DUPLICATE_ENABLED = true;\nexport const SAVE_AS_TEMPLATE_ENABLED = true;';
    expect(portesFranchies(anciens.slice(0, 6), toutOuvert)).toEqual([]);
  });

  it('TÉMOIN : drapeau éteint et section masquée sont lus comme tels', () => {
    const lecteur = (t: string) => () => t;
    expect(proofFailure({ file: 'x', flagOn: 'A' }, lecteur('const A = false;'))).toMatch(/pas actif/);
    expect(proofFailure({ file: 'x', flagOn: 'A' }, lecteur('export const A = true;'))).toBeNull();
    expect(proofFailure({ file: 'x', visibleSection: 's' }, lecteur("{ id: 's', hidden: true }"))).toMatch(/masquée/);
    expect(proofFailure({ file: 'x', visibleSection: 's' }, lecteur("{ id: 's', group: 'g' }"))).toBeNull();
    expect(proofFailure({ file: 'x', visibleSection: 's' }, lecteur(''))).toMatch(/introuvable/);
  });
});

describe('TÉMOINS : la garde voit ce qu’elle doit voir', () => {
  it('un chiffre nouveau dans un texte est détecté (chiffres et lettres, fr et en)', () => {
    expect(figuresOf('Jusqu\'à 7 membres')).toEqual(['7']);
    expect(figuresOf('jusqu’à sept membres')).toEqual(['7']);
    expect(figuresOf('up to seven members')).toEqual(['7']);
    expect(figuresOf('conservé un an')).toEqual(['1an']);
    expect(figuresOf('billed once a year')).toEqual([]);
    expect(figuresOf('© 2026 // 01')).toEqual(['01']);
    expect(figuresOf('// 01 · Time blocking')).toEqual([]);
  });

  it('un chiffre introduit hors du manifeste ferait échouer le balayage', () => {
    const faux = new Map(surfaces);
    faux.set('faq.a1', { fr: `${surfaces.get('faq.a1')!.fr} Et 7 projets offerts.` });
    const interdits: string[] = [];
    for (const [key, surf] of faux) {
      for (const token of new Set(figuresOf(surf.fr))) {
        if (!LANDING_PROMISES.some((p) => p.figures?.[token]?.some((pat) => matchesKey(pat, key)))) {
          interdits.push(`${key}:${token}`);
        }
      }
    }
    expect(interdits).toEqual(['faq.a1:7']);
  });

  it('une preuve qui disparaît est détectée (motif, fichier, interdit)', () => {
    const lecteur = (t: string | null) => () => t;
    expect(proofFailure({ file: 'x', has: 'a' }, lecteur('abc'))).toBeNull();
    expect(proofFailure({ file: 'x', has: 'zzz' }, lecteur('abc'))).toMatch(/ne contient plus/);
    expect(proofFailure({ file: 'x', re: 'z+' }, lecteur('abc'))).toMatch(/introuvable/);
    expect(proofFailure({ file: 'x', lacks: 'b' }, lecteur('abc'))).toMatch(/interdit/);
    expect(proofFailure({ file: 'x', has: 'a' }, lecteur(null))).toMatch(/absent/);
  });

  it('une promesse dont l’extrait a changé est détectée', () => {
    const text = surfaces.get('enterprise.pricing.i5')!.fr;
    expect(text.includes('Sans engagement, résiliable à tout moment')).toBe(true);
    expect(text.replace('résiliable à tout moment', 'résiliable sous préavis').includes('résiliable à tout moment')).toBe(false);
  });

  it('le lecteur du prérendu échoue au lieu de se taire si la structure change', () => {
    expect(() => prerenderPages({ '/x': { fr: 'a' } })).toThrow(/gabarit fr ou en absent/);
  });
});
