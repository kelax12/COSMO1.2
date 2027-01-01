// @vitest-environment jsdom
// Lien court par publication Instagram (`/r12`) : la redirection de
// `vercel.json` doit produire des paramètres que la mesure d'audience ET
// l'attribution des inscriptions savent lire.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeSourceValue } from './attribution';
import { utmParams } from './traffic';

interface Redirection { source: string; destination: string; permanent: boolean }

const { redirects } = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8')) as { redirects: Redirection[] };
const regle = redirects.find((r) => r.source.startsWith('/r:numero'));

describe('liens courts des reels', () => {
  it('redirige /r12 vers une arrivée attribuée à r12', () => {
    const motif = /^\/r:numero\((.+)\)$/.exec(regle?.source ?? '')?.[1] ?? '';
    const numero = new RegExp(`^/r(${motif})$`).exec('/r12')?.[1];
    expect(numero).toBe('12');

    const arrivee = new URL((regle?.destination ?? '').replace(':numero', numero ?? ''), 'https://thecosmo.app');
    expect(arrivee.pathname).toBe('/');
    const utm = utmParams(arrivee.search);
    expect(utm).toEqual({ utm_source: 'instagram', utm_medium: 'legende', utm_campaign: 'r12' });
    expect(normalizeSourceValue(utm.utm_source)).toBe('instagram');
    expect(normalizeSourceValue(utm.utm_campaign)).toBe('r12');
  });

  it('reste temporaire, pour pouvoir changer la page d’arrivée', () => {
    expect(regle?.permanent).toBe(false);
  });
});
