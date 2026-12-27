// ═══════════════════════════════════════════════════════════════════
// GARDE — toute variable de catalogue s'écrit `{{nom}}`, jamais `{nom}`
// ═══════════════════════════════════════════════════════════════════
//
// 🔴 POURQUOI (revue du 2026-09-02).
//
// `translate()` ne reconnaît que la double accolade. Une clé écrite avec une
// seule affiche donc son gabarit tel quel, à l'écran, sans rien casser :
//
//     "Etape {current} sur {total}"   → « Etape {current} sur {total} »
//
// C'est exactement ce que rendait le compteur d'étapes de `FirstRunSetup`, la
// fonctionnalité d'accueil livrée la veille (T-23). Personne ne l'avait vu, et
// aucune gate ne pouvait le voir :
//
//   - `i18n:check` compare les CLÉS des deux catalogues. Elles étaient
//     identiques des deux côtés, donc conformes.
//   - `i18n:scan` cherche du français resté dans le CODE. Une clé de catalogue
//     n'est pas du code, et « Etape » s'écrivait justement sans accent.
//   - TypeScript type la clé, jamais le contenu de la chaîne.
//
// La seule chose qui l'aurait attrapé est ce test. Il coûte trois lignes et
// couvre les 19 namespaces, dans les deux langues.
//
// ⚠️ Un `{` littéral dans une traduction devrait être échappé plutôt que
// toléré ici : le jour où un texte en a réellement besoin, ajouter une
// exception NOMMÉE, pas assouplir l'expression régulière.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const LOCALES_DIR = 'src/locales';

/** `{nom}` non précédé et non suivi d'une seconde accolade. */
const SINGLE_BRACE = /(?<!\{)\{[a-zA-Z][a-zA-Z0-9_]*\}(?!\})/g;

interface Offender {
  file: string;
  key: string;
  value: string;
}

function walkCatalog(
  node: unknown,
  prefix: string,
  file: string,
  out: Offender[],
): void {
  if (typeof node === 'string') {
    const hits = node.match(SINGLE_BRACE);
    if (hits) out.push({ file, key: prefix, value: node });
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      walkCatalog(v, prefix ? `${prefix}.${k}` : k, file, out);
    }
  }
}

describe('catalogues i18n — syntaxe d’interpolation', () => {
  const locales = readdirSync(LOCALES_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);

  it('au moins deux locales sont vérifiées', () => {
    // Sans cette assertion, un chemin cassé rendrait le test vert à vide.
    expect(locales.length).toBeGreaterThanOrEqual(2);
  });

  it.each(locales)('%s : aucune variable en simple accolade', (locale) => {
    const dir = join(LOCALES_DIR, locale);
    const offenders: Offender[] = [];

    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const catalog = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      walkCatalog(catalog, '', `${locale}/${file}`, offenders);
    }

    expect(
      offenders.map((o) => `${o.file} → ${o.key} : ${o.value}`),
      'Ces chaînes affichent leur gabarit au lieu de la valeur.\n' +
        'La syntaxe reconnue par `translate()` est `{{nom}}`, avec DEUX accolades.',
    ).toEqual([]);
  });
});

// ── « Vous » partout en mode entreprise : aucun catalogue entreprise ne tutoie. ──

const isCompany = (file: string) => file.startsWith('org') || file === 'portfolio.json';

/** Pronoms et possessifs de la deuxième personne du singulier. */
const PRONOUNS: Record<'fr' | 'hr', RegExp> = {
  fr: /(?<![\p{L}-])(tu|toi|te|ton|ta|tes|tiens?|tienne)(?![\p{L}-])|(?<![\p{L}])t['’]/iu,
  hr: /(?<![\p{L}-])(ti|tebe|tebi|tvoj\p{L}*|možeš|imaš|želiš|trebaš|nisi|ćeš)(?![\p{L}-])/iu,
};
/** Impératifs singuliers des écrans : ceux qu'un « il » au présent n'écrit pas en tête de phrase. */
const IMPERATIVE = /(?:^|[.!?:;] )(Ajoute|Choisis|Clique|Coche|Essaie|Génère|Glisse|Saisis|Vérifie)(?![\p{L}])|-le(?![\p{L}])(?<=(copie|envoie|ouvre|ajoute)-le)/u;

const strings = (node: unknown, path = ''): [string, string][] =>
  typeof node === 'string'
    ? [[path, node]]
    : Object.entries((node ?? {}) as Record<string, unknown>).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));

const offenders = (lang: 'fr' | 'hr') => {
  const dir = join(process.cwd(), 'src/locales', lang);
  return readdirSync(dir).filter(isCompany).flatMap((file) =>
    strings(JSON.parse(readFileSync(join(dir, file), 'utf8')))
      .filter(([, v]) => PRONOUNS[lang].test(v) || (lang === 'fr' && IMPERATIVE.test(v)))
      .map(([k, v]) => `${file} ${k} : ${v}`),
  );
};

describe('catalogues entreprise : vouvoiement', () => {
  it('la garde reconnaît un tutoiement', () => {
    for (const s of ['Tes tâches', 'Rien ne t’attend.', 'Ajoute un mémo.', 'copie-le']) {
      expect(PRONOUNS.fr.test(s) || IMPERATIVE.test(s), s).toBe(true);
    }
    expect(PRONOUNS.hr.test('Tvoj pregled je prazan.')).toBe(true);
  });
  it.each(['fr', 'hr'] as const)('%s ne tutoie nulle part', (lang) => {
    expect(offenders(lang)).toEqual([]);
  });
});

// ── Texte écrit dans le JSX : il reste en français pour un lecteur anglais ou
// croate. `i18n:scan` lit des mots français connus, pas l'arbre du code.
const SRC = join(process.cwd(), 'src');
const ATTRIBUTES = new Set(['aria-label', 'title', 'placeholder', 'alt']);
/** Console interne, en français, et banc de composants : jamais montrés aux utilisateurs. */
const INTERNAL = [/^pages[\\/]Admin/, /^pages[\\/]admin[\\/]/, /^components[\\/]admin[\\/]/, /^components[\\/]showcase[\\/]/, /__test__/, /^test[\\/]/];
/** Noms propres, sigles, unités et exemples identiques dans les trois langues. */
const NEUTRAL = /^(Cosmo( · 12)?|Logo Cosmo|Cosmo App|COSMO|Email|Total|Google|Nova Studio|COSMO-X+|OKRs?|CSV|PDF|UTC|FAQ|Blog|ESC|DELETE|min|https?:\S*|\S+@\S+)$/;

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const path = join(dir, e.name);
  if (e.isDirectory()) return files(path);
  return e.name.endsWith('.tsx') && !e.name.includes('.test.') ? [path] : [];
});

const isWords = (text: string) => /\p{L}{3,}/u.test(text) && !NEUTRAL.test(text);

/** Textes affichés sans passer par un catalogue. */
function hardcodedTexts(source: string): string[] {
  const found: string[] = [];
  const literal = (node: ts.Node | undefined): string | null => {
    if (!node) return null;
    if (ts.isJsxExpression(node)) return literal(node.expression);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(' ');
    return null;
  };
  const visit = (node: ts.Node) => {
    let text: string | null = null;
    if (ts.isJsxText(node)) text = node.text;
    else if (ts.isJsxAttribute(node) && ATTRIBUTES.has(node.name.getText())) text = literal(node.initializer);
    else if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) text = literal(node);
    const clean = text?.replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim();
    if (clean && isWords(clean)) found.push(clean);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile('x.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return found;
}

describe('aucun texte en dur dans le JSX', () => {
  it('voit un enfant, un attribut et un gabarit', () => {
    expect(hardcodedTexts('<b title="Fermer">Partager {`${n} membres`}{t("x")}</b>')).toEqual(['Fermer', 'Partager', 'membres']);
    expect(hardcodedTexts('<b className="text-sm">{t("close")} Cosmo · 12</b>')).toEqual([]);
  });

  it('src/ : tout passe par un catalogue', () => {
    const offenders = files(SRC)
      .map((path) => relative(SRC, path))
      .filter((path) => !INTERNAL.some((re) => re.test(path)))
      .flatMap((path) => hardcodedTexts(readFileSync(join(SRC, path), 'utf8')).map((text) => `${path} : ${text}`));
    expect(offenders).toEqual([]);
  });
});
