// Un texte écrit dans le JSX reste en français pour un lecteur anglais ou
// croate, et aucune garde `i18n:*` ne le voit : elles comparent des catalogues.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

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
export function hardcodedTexts(source: string): string[] {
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
