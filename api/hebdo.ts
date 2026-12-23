// Page publique du partage hebdo (`/hebdo/<jeton>`, mig. 268), côté serveur.
//
// Les robots des réseaux (X, LinkedIn) n'exécutent pas le JavaScript : sans
// cette fonction, ils liraient les balises OG génériques de l'app. Elle sert
// `app.html` en y remplaçant titre, robots, OG et Twitter par ceux du rapport,
// puis la SPA démarre normalement.
//
// - Lecture par la RPC publique `get_public_weekly_share` avec la clé PUBLIQUE
//   (la même que le navigateur) : liste blanche, jeton révocable, rien d'autre.
// - `noindex` par défaut (balise ET en-tête `X-Robots-Tag`) ; `index` seulement
//   si l'auteur l'a demandé et que la semaine montre une activité (la RPC le
//   calcule). Jeton inconnu ou révoqué : `noindex`, page « introuvable » de la SPA.
// - Toute erreur rend `app.html` inchangé en `noindex` : jamais une page cassée.

export const config = { runtime: 'edge' };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKET = 'weekly-share';
const SITE = 'https://thecosmo.app';

export interface PublicShareMeta {
  title: string;
  description: string;
  url: string;
  image: string | null;
  indexable: boolean;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Retire les balises génériques de l'app et pose celles du rapport. */
export function injectMeta(html: string, m: PublicShareMeta): string {
  const stripped = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="(robots|description)"[^>]*>\s*/gi, '')
    .replace(/<meta\s+(property|name)="(og|twitter):[^"]*"[^>]*>\s*/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, '');
  const tags = [
    `<title>${esc(m.title)}</title>`,
    `<meta name="robots" content="${m.indexable ? 'index, follow' : 'noindex, follow'}" />`,
    `<meta name="description" content="${esc(m.description)}" />`,
    `<link rel="canonical" href="${esc(m.url)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="Cosmo" />`,
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${esc(m.url)}" />`,
    `<meta property="og:image" content="${esc(m.image ?? `${SITE}/og-card.png`)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(m.title)}" />`,
    `<meta name="twitter:description" content="${esc(m.description)}" />`,
    `<meta name="twitter:image" content="${esc(m.image ?? `${SITE}/og-card.png`)}" />`,
  ].join('\n    ');
  // Fonction, pas chaîne : un « $ » d'un nom affiché n'est pas un motif de remplacement.
  return stripped.replace(/<\/head>/i, () => `    ${tags}\n  </head>`);
}

interface RpcShare {
  display_name: string | null;
  indexable: boolean;
  has_image: boolean;
  snapshot: { tasksCompleted?: number; habitChecks?: number; habitSlots?: number } | null;
}

export function metaFor(share: RpcShare | null, token: string, lang: 'fr' | 'en', supabaseUrl: string): PublicShareMeta {
  const url = `${SITE}${lang === 'en' ? '/en' : ''}/hebdo/${token}`;
  if (!share) {
    return { title: 'Cosmo', description: '', url, image: null, indexable: false };
  }
  const s = share.snapshot ?? {};
  const tasks = Math.max(0, Number(s.tasksCompleted) || 0);
  const rate = s.habitSlots ? Math.round(((Number(s.habitChecks) || 0) / s.habitSlots) * 100) : 0;
  const name = share.display_name?.trim();
  const title = lang === 'en'
    ? `${name ? `${name}'s week` : 'A week'} on Cosmo`
    : `${name ? `Semaine partagée par ${name}` : 'Une semaine'} sur Cosmo`;
  const description = lang === 'en'
    ? `${tasks} tasks completed, ${rate}% of habits kept. Made with Cosmo.`
    : `${tasks} tâches terminées, ${rate} % d'habitudes tenues. Fait avec Cosmo.`;
  const image = share.has_image ? `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${token}.png` : null;
  return { title, description, url, image, indexable: share.indexable === true };
}

const htmlResponse = (body: string, indexable: boolean, status = 200) =>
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
  const token = reqUrl.searchParams.get('t') ?? '';
  const lang = reqUrl.searchParams.get('lang') === 'en' ? 'en' : 'fr';

  const appRes = await fetch(new URL('/app.html', reqUrl.origin));
  if (!appRes.ok) return new Response(null, { status: 502 });
  const html = await appRes.text();

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!UUID_RE.test(token) || !supabaseUrl || !anonKey) {
    return htmlResponse(injectMeta(html, metaFor(null, UUID_RE.test(token) ? token : '', lang, '')), false);
  }

  let share: RpcShare | null = null;
  try {
    const r = await fetch(`${supabaseUrl}/rest/v1/rpc/get_public_weekly_share`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_token: token }),
    });
    if (r.ok) share = (await r.json()) as RpcShare | null;
  } catch {
    share = null;
  }
  const meta = metaFor(share, token, lang, supabaseUrl);
  return htmlResponse(injectMeta(html, meta), meta.indexable);
}
