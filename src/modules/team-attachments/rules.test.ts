import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { linkRights, normalizeUrl, safeHref, siteOf } from './rules';
import type { TeamLink } from './types';

const ok = (input: string) => (normalizeUrl(input) as { url: string }).url;

/** Adresses que la base doit juger comme l'écran. */
const ACCEPTED = ['https://figma.com/x', 'http://intranet:8080', 'https://figma.com/@equipe?u=a@b.fr#x', 'figma.com/x'];
const REFUSED = [
  '', '   ', 'bonjour', 'figma.com/fichier 12', 'javascript:alert(1)', 'JavaScript:alert(1)', 'java\nscript:alert(1)',
  'data:text/html,x', 'vbscript:x', 'file:///etc/passwd', 'mailto:a@b.fr', 'ftp://figma.com', 'https://', 'https:figma.com',
  'https://moi:secret@figma.com', 'https://figma.com@pirate.test', 'moi@figma.com',
];

describe('normalizeUrl', () => {
  it('complète une adresse sans protocole, port compris', () => {
    expect(ok(' figma.com/x ')).toBe('https://figma.com/x');
    expect(ok('//figma.com/x')).toBe('https://figma.com/x');
    expect(ok('exemple.fr:8080/a')).toBe('https://exemple.fr:8080/a');
    expect(ok('http://intranet/a')).toBe('http://intranet/a');
  });

  it.each(REFUSED)('refuse %j', (input) => {
    expect(normalizeUrl(input)).toEqual({ error: 'invalid' });
    expect(safeHref(input)).toBeUndefined();
  });

  it('juge la longueur de l’adresse enregistrée : 2 000 passe, 2 001 non', () => {
    const base = 'https://figma.com/';
    expect(ok(base + 'a'.repeat(2000 - base.length))).toHaveLength(2000);
    expect(normalizeUrl(base + 'a'.repeat(2001 - base.length))).toEqual({ error: 'tooLong' });
    // Un accent compte trois fois une fois encodé.
    expect(normalizeUrl(base + 'é'.repeat(1000))).toEqual({ error: 'tooLong' });
  });

  // Différée, puis déplacée dans `migration/` à l'application.
  const SQL_285 = ['supabase/migration', 'supabase/migration-differee'].map((d) => `${d}/285_team_attachments.sql`).find(existsSync) ?? '';

  it('la contrainte de la mig. 285 accepte et refuse les mêmes', () => {
    const sql = readFileSync(SQL_285, 'utf8');
    const source = /CHECK \(url ~\* '(.+)'\)/.exec(sql)?.[1] ?? '';
    const re = new RegExp(source.split('[:space:]').join('\\s').split('[:cntrl:]').join('\\x00-\\x1f\\x7f'), 'i');
    for (const url of ACCEPTED) expect(re.test(ok(url)), url).toBe(true);
    for (const url of [...REFUSED, 'figma.com/x', 'https://pirate.test\\@figma.com']) expect(re.test(url), url).toBe(false);
  });

  it('la preuve 285 embarque la migration telle quelle', () => {
    const lf = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
    const body = lf(SQL_285).replace(/^(BEGIN|COMMIT);\n+/gm, '').trimEnd();
    expect(lf('supabase/proofs/285.proof.sql')).toContain(body);
  });
});

it('siteOf : le nom du site, sans www', () => {
  expect(siteOf('https://www.notion.so/a')).toBe('notion.so');
});

describe('linkRights', () => {
  const project = { id: 'p', ownerId: 'owner', archivedAt: null };
  const link = { id: 'l', authorId: 'author' } as TeamLink;
  const rights = (userId: string | undefined, extra = {}) => {
    const r = linkRights({
      userId, isAdmin: false, project,
      projectMembers: [
        { projectId: 'p', userId: 'lead', role: 'lead' },
        { projectId: 'p', userId: 'viewer', role: 'viewer' },
        { projectId: 'autre', userId: 'member', role: 'viewer' },
      ],
      ...extra,
    });
    return [r.canAdd, r.canRemove(link)];
  };

  it('qui ajoute, qui retire', () => {
    expect(rights('member')).toEqual([true, false]);
    expect(rights('author')).toEqual([true, true]);
    expect(rights('owner')).toEqual([true, true]);
    expect(rights('lead')).toEqual([true, true]);
    expect(rights('viewer')).toEqual([false, false]);
    expect(rights('viewer', { isAdmin: true })).toEqual([true, true]);
  });

  it('projet archivé, inconnu ou personne inconnue : lecture seule', () => {
    expect(rights('owner', { isAdmin: true, project: { ...project, archivedAt: '2026-01-01' } })).toEqual([false, false]);
    expect(rights('owner', { project: undefined })).toEqual([false, false]);
    expect(rights(undefined)).toEqual([false, false]);
  });
});
