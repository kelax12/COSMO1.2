// ═══════════════════════════════════════════════════════════════════
// Désinscription d'un e-mail programmé (mig. 280, non appliquée).
//
// Publique (`verify_jwt = false`) : la personne n'est pas forcément connectée.
// La preuve est le JETON aléatoire de l'abonnement, qu'elle seule a reçu.
// Aucun secret d'environnement : rien à oublier de poser.
//
// · GET  : ne supprime RIEN (les antivirus suivent les liens) ; renvoie vers
//   la page de confirmation de l'application.
// · POST : supprime l'abonnement (bouton de la page, ou désinscription en un
//   clic de la messagerie, RFC 8058). Jeton inconnu : même réponse.
// ═══════════════════════════════════════════════════════════════════
import { createClient } from 'npm:@supabase/supabase-js@2'
import { requireEnv } from '../_shared/env.ts'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const reply = (body: string, status: number) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const token = url.searchParams.get('token') ?? ''
  if (!UUID_RE.test(token)) return reply('invalid_token', 400)

  if (req.method === 'GET') {
    const lang = encodeURIComponent(url.searchParams.get('lang') ?? 'fr')
    return new Response(null, { status: 303, headers: { Location: `${requireEnv('APP_URL')}/api/unsubscribe?token=${token}&lang=${lang}` } })
  }
  if (req.method !== 'POST') return reply('method_not_allowed', 405)

  const admin = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'))
  const { error } = await admin.from('org_mail_subscriptions').delete().eq('unsubscribe_token', token)
  if (error) return reply('unavailable', 503)
  return reply('unsubscribed', 200)
})
