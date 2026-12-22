// Page de désinscription d'un e-mail programmé (`/api/unsubscribe?token=`).
//
// Ici et pas dans l'Edge Function : Supabase sert son HTML en texte brut.
// GET affiche un bouton et ne supprime rien ; le POST du bouton appelle
// `org-mail-unsubscribe`. Aucun secret : le jeton du lien suffit.

export const config = { runtime: 'edge' };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TEXTS = {
  fr: { title: 'Ne plus recevoir cet e-mail', ask: 'Vous ne recevrez plus cet envoi programmé.', button: 'Me désinscrire', done: 'C’est fait. Cet e-mail ne vous sera plus envoyé.', fail: 'La désinscription n’a pas abouti. Réessayez dans quelques minutes.', invalid: 'Ce lien n’est pas valable.' },
  en: { title: 'Stop receiving this email', ask: 'You will no longer receive this scheduled email.', button: 'Unsubscribe', done: 'Done. This email will no longer be sent to you.', fail: 'Unsubscribing failed. Please try again in a few minutes.', invalid: 'This link is not valid.' },
  hr: { title: 'Prestanite primati ovu poruku', ask: 'Više nećete primati ovu zakazanu poruku.', button: 'Odjavi me', done: 'Gotovo. Ovu poruku više nećete primati.', fail: 'Odjava nije uspjela. Pokušajte ponovno za nekoliko minuta.', invalid: 'Ova poveznica nije valjana.' },
};

type Lang = keyof typeof TEXTS;

/** Tout ce qui est inséré vient de `TEXTS` : aucune valeur de l'URL n'est rendue. */
export function page(lang: Lang, message: string, withButton: boolean): string {
  const t = TEXTS[lang];
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${t.title}</title></head>`
    + '<body style="font-family:system-ui,sans-serif;max-width:420px;margin:12vh auto;padding:0 20px;color:#0f172a;line-height:1.5">'
    + `<h1 style="font-size:20px">${t.title}</h1><p>${message}</p>`
    + (withButton
      ? `<form method="post"><button type="submit" style="min-height:44px;padding:0 20px;border:0;border-radius:8px;background:#2563eb;color:#fff;font-size:15px;font-weight:600;cursor:pointer">${t.button}</button></form>`
      : '')
    + '</body></html>';
}

const respond = (body: string, status: number) =>
  new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' },
  });

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const raw = url.searchParams.get('lang');
  const lang: Lang = raw === 'en' || raw === 'hr' ? raw : 'fr';
  const t = TEXTS[lang];
  if (req.method !== 'GET' && req.method !== 'POST') return new Response(null, { status: 405 });
  const token = url.searchParams.get('token') ?? '';
  if (!UUID_RE.test(token)) return respond(page(lang, t.invalid, false), 400);
  if (req.method === 'GET') return respond(page(lang, t.ask, true), 200);

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  if (!supabaseUrl) return respond(page(lang, t.fail, false), 503);
  try {
    const r = await fetch(`${supabaseUrl}/functions/v1/org-mail-unsubscribe?token=${token}`, { method: 'POST' });
    if (!r.ok) return respond(page(lang, t.fail, true), 502);
  } catch {
    return respond(page(lang, t.fail, true), 502);
  }
  return respond(page(lang, t.done, false), 200);
}
