import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sameSecret } from '../supabase/functions/_shared/same-secret';

const ROOT = 'supabase/functions';

describe('sameSecret (SV-10)', () => {
  it('accepte le secret exact, accents compris', () => {
    expect(sameSecret('abc123', 'abc123')).toBe(true);
    expect(sameSecret('clé-é', 'clé-é')).toBe(true);
  });

  it('refuse un préfixe, une suite, une différence et une absence', () => {
    expect(sameSecret('abc12', 'abc123')).toBe(false);
    expect(sameSecret('abc1234', 'abc123')).toBe(false);
    expect(sameSecret('abc124', 'abc123')).toBe(false);
    expect(sameSecret('', 'abc123')).toBe(false);
    expect(sameSecret(null, 'abc123')).toBe(false);
  });

  it('échec fermé : un secret attendu absent ou vide refuse tout', () => {
    expect(sameSecret('', '')).toBe(false);
    expect(sameSecret('x', undefined)).toBe(false);
  });
});

describe('aucune fonction ne compare un secret par `===` ou `!==`', () => {
  const functions = readdirSync(ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== '_shared')
    .map((d) => ({ slug: d.name, src: readFileSync(`${ROOT}/${d.name}/index.ts`, 'utf8') }));

  it('le parcours voit les fonctions planifiées', () => {
    expect(functions.filter((f) => f.src.includes('x-cron-secret')).length).toBeGreaterThanOrEqual(6);
  });

  it.each(functions.map((f) => [f.slug, f.src] as const))('%s', (_slug, src) => {
    expect(src).not.toMatch(/[!=]==\s*CRON_SECRET/);
    if (src.includes("headers.get('x-cron-secret')")) expect(src).toContain('sameSecret(');
  });
});
