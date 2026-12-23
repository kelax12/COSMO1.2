// Carte d'aperçu d'un profil `@pseudo` (mig. 270, lot 6), 1200 x 630.
//
// Carte FIXE : logo Cosmo, avatar, nom, `@pseudo`. Aucune activité, aucune
// statistique : l'aperçu d'un lien ne révèle rien de plus que l'identité
// (décision d'Axel). Appelée par `og:image` de `api/profile-page.ts`.
//
// - Lecture par `get_profile` avec la clé PUBLIQUE, comme la page : profil
//   inconnu ou masqué → 404, jamais une carte.
// - L'avatar n'est dessiné que si c'est une URL https ; un emoji ou une image
//   en data URL cèdent la place aux initiales.
// - Éléments écrits en objets `{ type, props }` (forme acceptée par satori) :
//   pas de JSX dans `api/` (`tsconfig.api.json`).
import { ImageResponse } from '@vercel/og';

// Runtime Node, seul de `api/` : le build edge de `@vercel/og` 1.0.2 et 1.0.3
// importait le module Node `module` (fflate), refusé par Vercel Edge ; la 1.0.1
// embarque satori 0.29.0 (GHSA-wx4j-mvgx-mqwp) ; la 1.0.3 ne se charge pas sous
// Node (témoin : `__tests__/profile-og.test.ts`). Signature Web : `{ fetch }`.
export const config = { runtime: 'nodejs' };

/** Copie de `USERNAME_RE` (`src/modules/profile/username.ts`). */
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const ACCENT = '#4f46e5';

interface RpcProfile {
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
}

interface Node {
  type: string;
  props: Record<string, unknown> & { children?: unknown };
}

const el = (type: string, style: Record<string, unknown>, children?: unknown, extra: Record<string, unknown> = {}): Node => ({
  type,
  props: { style, children, ...extra },
});

export function initialsOf(name: string): string {
  return name
    .replace(/^@/, '')
    .split(/[\s_]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';
}

export function cardTree(name: string, username: string, avatar: string | null): Node {
  const avatarNode = avatar
    ? el('img', { width: 220, height: 220, borderRadius: 110, objectFit: 'cover' }, undefined, { src: avatar, width: 220, height: 220 })
    : el('div', {
        width: 220, height: 220, borderRadius: 110, background: ACCENT, color: '#fff',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 96, fontWeight: 700,
      }, initialsOf(name));
  return el('div', {
    width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
    background: '#ffffff', padding: 72, fontFamily: 'sans-serif',
  }, [
    el('div', { display: 'flex', fontSize: 40, fontWeight: 700, color: ACCENT }, 'Cosmo'),
    el('div', { display: 'flex', flex: 1, alignItems: 'center', gap: 56 }, [
      avatarNode,
      el('div', { display: 'flex', flexDirection: 'column', maxWidth: 680 }, [
        el('div', { display: 'flex', fontSize: 72, fontWeight: 700, color: '#0f172a', lineHeight: 1.1 }, name),
        el('div', { display: 'flex', fontSize: 44, color: '#64748b', marginTop: 16 }, `@${username}`),
      ]),
    ]),
  ]);
}

async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
  const username = (new URL(req.url).searchParams.get('u') ?? '').toLowerCase();
  if (!USERNAME_RE.test(username)) return new Response(null, { status: 404 });

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return new Response(null, { status: 503 });

  let profile: RpcProfile | null;
  try {
    const r = await fetch(`${supabaseUrl}/rest/v1/rpc/get_profile`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_username: username }),
    });
    if (!r.ok) return new Response(null, { status: 502 });
    profile = (await r.json()) as RpcProfile | null;
  } catch {
    return new Response(null, { status: 502 });
  }
  if (!profile) return new Response(null, { status: 404 });

  const name = (profile.display_name?.trim() || `@${username}`).slice(0, 40);
  const avatar = profile.avatar_url && /^https:\/\//i.test(profile.avatar_url) ? profile.avatar_url : null;
  const tree = cardTree(name, username, avatar) as unknown as ConstructorParameters<typeof ImageResponse>[0];

  return new ImageResponse(tree, {
    width: 1200,
    height: 630,
    headers: { 'cache-control': 'public, max-age=0, s-maxage=3600' },
  });
}

export default { fetch: handler };
