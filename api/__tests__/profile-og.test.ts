// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// La fonction est chargée dans un VRAI processus Node, pas par Vitest : une
// dépendance qui casse au chargement (500 sur chaque appel en production) ne se
// voit ni à la compilation ni avec un module mocké.
const MODULE = new URL('../profile-og.ts', import.meta.url).href;

const SCRIPT = `
process.env.VITE_SUPABASE_URL = 'https://base.invalid';
process.env.VITE_SUPABASE_ANON_KEY = 'cle-publique-de-test';
globalThis.fetch = async (input, init) => {
  if (!String(input).startsWith('https://base.invalid/')) throw new Error('réseau interdit : ' + input);
  const { p_username } = JSON.parse(init.body);
  return Response.json(p_username === 'alice' ? { username: 'alice', display_name: 'Alice Martin', avatar_url: null } : null);
};
const { default: fn } = await import(${JSON.stringify(MODULE)});
const call = (u) => fn.fetch(new Request('https://thecosmo.app/api/profile-og?u=' + u));
const inconnu = await call('zzzzqqq_x');
const carte = await call('alice');
const octets = new Uint8Array(await carte.arrayBuffer());
console.log(JSON.stringify({
  inconnu: inconnu.status,
  carte: carte.status,
  type: carte.headers.get('content-type'),
  signature: [...octets.slice(0, 4)],
  largeur: new DataView(octets.buffer).getUint32(16),
}));
`;

describe('api/profile-og, chargé par Node', () => {
  it('404 pour un profil inconnu, PNG 1200 px pour un profil visible', () => {
    const sortie = execFileSync(process.execPath, ['--input-type=module', '-e', SCRIPT], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    expect(JSON.parse(sortie.trim().split('\n').at(-1)!)).toEqual({
      inconnu: 404,
      carte: 200,
      type: 'image/png',
      signature: [0x89, 0x50, 0x4e, 0x47],
      largeur: 1200,
    });
  }, 60_000);
});
