// Page publique `/@pseudo` (mig. 270, lot 6), côté serveur.
//
// Les robots des réseaux (X, LinkedIn) et des moteurs n'exécutent pas
// toujours le JavaScript : cette fonction sert `app.html` en y remplaçant
// titre, robots, canonical, OG et Twitter par ceux du profil, puis la SPA
// (`PublicProfilePage`) démarre normalement. Même gabarit que `hebdo.ts`.
//
// - Lecture par la RPC `get_profile` avec la clé PUBLIQUE (la même que le
//   navigateur, visiteur anonyme) : la RPC décide de ce qui est visible.
// - `index` si l'interrupteur « Profil public » est ON (même vide), sinon
//   `noindex` (balise ET en-tête `X-Robots-Tag`).
// - Pseudo inconnu ou profil masqué (la RPC rend NULL) : 404 réel, `noindex`,
//   la SPA affiche sa page introuvable.
// - Aperçu du lien : carte fixe (logo, avatar, nom, `@pseudo`), sans activité.
//   Dessinée par `api/profile-og.ts` ; profil absent : l'image générique de l'app.
// - Toute erreur rend `app.html` en `noindex` : jamais une page cassée.
import { injectMeta, type PublicShareMeta } from './hebdo.js';

export const config = { runtime: 'edge' };

/** Copie de `USERNAME_RE` (`src/modules/profile/username.ts`) : l'alias `@/` ne résout pas ici. */
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const SITE = 'https://thecosmo.app';

interface RpcProfile {
  username: string | null;
  display_name: string | null;
  indexable: boolean;
  private: boolean;
}

export function profileMetaFor(p: RpcProfile | null, username: string, lang: 'fr' | 'en'): PublicShareMeta {
  const url = `${SITE}${lang === 'en' ? '/en' : ''}/@${username}`;
  if (!p) return { title: 'Cosmo', description: '', url, image: null, indexable: false };
  const name = p.display_name?.trim() || `@${username}`;
  const title = `${name} (@${username}) · Cosmo`;
  const description = p.private
    ? (lang === 'en' ? `${name}'s profile on Cosmo is private.` : `Le profil de ${name} sur Cosmo est privé.`)
    : (lang === 'en' ? `${name}'s profile on Cosmo.` : `Le profil de ${name} sur Cosmo.`);
  const image = `${SITE}/api/profile-og?u=${encodeURIComponent(username)}`;
  return { title, description, url, image, indexable: p.indexable === true };
}

const htmlResponse = (body: string, indexable: boolean, status: number) =>
  new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=300',
      'x-robots-tag': indexable ? 'index, follow' : 'noindex, follow',
    },
  });

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
  const reqUrl = new URL(req.url);
  const username = (reqUrl.searchParams.get('u') ?? '').toLowerCase();
  const lang = reqUrl.searchParams.get('lang') === 'en' ? 'en' : 'fr';

  const appRes = await fetch(new URL('/app.html', reqUrl.origin));
  if (!appRes.ok) return new Response(null, { status: 502 });
  const html = await appRes.text();

  if (!USERNAME_RE.test(username)) {
    return htmlResponse(injectMeta(html, profileMetaFor(null, '', lang)), false, 404);
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    // Configuration absente : la SPA sait encore lire le profil, on ne ment pas en 404.
    return htmlResponse(injectMeta(html, profileMetaFor(null, username, lang)), false, 200);
  }

  let profile: RpcProfile | null = null;
  let failed = false;
  try {
    const r = await fetch(`${supabaseUrl}/rest/v1/rpc/get_profile`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_username: username }),
    });
    if (r.ok) profile = (await r.json()) as RpcProfile | null;
    else failed = true;
  } catch {
    failed = true;
  }
  // Base injoignable : page servie en `noindex`, jamais un faux 404.
  if (failed) return htmlResponse(injectMeta(html, profileMetaFor(null, username, lang)), false, 200);

  const meta = profileMetaFor(profile, username, lang);
  return htmlResponse(injectMeta(html, meta), meta.indexable, profile ? 200 : 404);
}
