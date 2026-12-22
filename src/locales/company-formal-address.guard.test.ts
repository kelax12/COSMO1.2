// « Vous » partout en mode entreprise : aucun catalogue entreprise ne tutoie.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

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
