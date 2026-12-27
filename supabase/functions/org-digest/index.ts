// ═══════════════════════════════════════════════════════════════════
// Notifications d'entreprise par e-mail (mig. 162, audit 2026-09-23, M14)
//
// Deux modes, appelés par pg_cron (jobs `cosmo-org-digest-hourly` et
// `cosmo-org-digest-daily`, mig. 246, journal `cron_runs`) ; rattrapage par
// `.github/workflows/org-digest.yml`, à la main :
//   · `hourly` : les types que chacun a choisi de recevoir AUSSI par e-mail ;
//   · `daily`  : le résumé quotidien de ce qui reste non lu.
// La sélection est faite en base (`org_notifications_to_email`, service_role
// seulement) : non lues, pas encore envoyées, moins de deux jours.
//
// ── DROITS ─────────────────────────────────────────────────────────
//
// La sélection rend des noms sans vérifier qui peut les lire : ils ne sont
// PAS repris. Chaque nom et chaque lien sont relus puis filtrés au moment de
// l'envoi (`_shared/org-digest-build.ts`). Lecture en échec : rien ne part
// pour cette organisation, le passage suivant retente.
//
// ── IDEMPOTENCE ────────────────────────────────────────────────────
//
// `emailed_at` est posé APRÈS l'envoi, destinataire par destinataire : une
// panne ne perd pas de notification. Le même lot retenté porte la même
// `Idempotency-Key` (gardée 24 heures par Resend) et ne part pas deux fois ;
// une notification arrivée entre-temps change la clé. Clé déjà servie avec un
// autre contenu (409) : le courriel est parti, `emailed_at` est posé (`sendDigest`).
//
// ❌ Pas d'expéditeur par défaut, pas de garde conditionnée à son propre
//    secret, pas de corps de fournisseur relayé (mêmes règles que
//    `renewal-notice`, cf. `src/edge-mail-functions.guard.test.ts`).
// ═══════════════════════════════════════════════════════════════════
import { createClient } from 'npm:@supabase/supabase-js@2'
import { opsAlert } from '../_shared/alert.ts'
import { composeDigest, toDigestLocale } from '../_shared/org-digest-text.ts'
import { buildItems, loadDigestContext, type DigestSourceRow } from '../_shared/org-digest-build.ts'
import { chunks, loadOrgPrefs } from '../_shared/org-mail-data.ts'
import { digestMailKey, sendDigest } from '../_shared/org-mail-send.ts'
import { withCronLease } from '../_shared/cron-lease.ts'
import { sameSecret } from '../_shared/same-secret.ts'

const APP_URL = Deno.env.get('APP_URL') ?? 'https://thecosmo.app'
const MAIL_FROM = Deno.env.get('BUG_REPORT_FROM')
const CRON_SECRET = Deno.env.get('CRON_SECRET')

interface Row extends DigestSourceRow {
  org_id: string
  org_name: string
  email: string
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  // Échec fermé : sans secret posé, la fonction refuse tout (cf. renewal-notice).
  if (!CRON_SECRET) {
    await opsAlert('org-digest', 'CRON_SECRET absent, la fonction refuse tout appel : aucun e-mail de notification ne part')
    return json({ error: 'cron_secret_not_configured' }, 503)
  }
  if (!sameSecret(req.headers.get('x-cron-secret'), CRON_SECRET)) return json({ error: 'unauthorized' }, 401)
  if (!MAIL_FROM) {
    await opsAlert('org-digest', 'BUG_REPORT_FROM absent : aucun e-mail de notification ne peut partir')
    return json({ error: 'sender_not_configured' }, 503)
  }
  const apiKey = Deno.env.get('RESEND_API_KEY')
  if (!apiKey) {
    await opsAlert('org-digest', 'RESEND_API_KEY absent : aucun e-mail de notification ne peut partir')
    return json({ error: 'mail_not_configured' }, 503)
  }

  const mode = new URL(req.url).searchParams.get('mode') === 'daily' ? 'daily' : 'hourly'
  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')

  // Bail du job (mig. 245, `_shared/cron-lease.ts`) : deux passages simultanés
  // (pg_cron et GitHub pendant la bascule, un rattrapage manuel) ne travaillent
  // jamais ensemble. Le second rend `skipped` sans rien lire ni envoyer.
  return withCronLease((fn, args) => admin.rpc(fn, args), `org-digest:${mode}`, {
    onBusy: () => json({ mode, skipped: 'already_running' }, 200),
    onError: async () => {
      await opsAlert('org-digest', `bail du job illisible (cron_lease_acquire en echec) : aucun courriel ce passage (${mode})`)
      return json({ error: 'lease_failed' }, 500)
    },
    work: async () => {
      const { data, error } = await admin.rpc('org_notifications_to_email', { p_mode: mode })
      if (error) {
        await opsAlert('org-digest', `selection des notifications a envoyer en echec (${mode})`)
        return json({ error: 'query_failed' }, 500)
      }

      // Un courriel par destinataire et par organisation.
      const orgs = new Map<string, Map<string, Row[]>>()
      for (const r of (data ?? []) as Row[]) {
        const batches = orgs.get(r.org_id) ?? new Map<string, Row[]>()
        orgs.set(r.org_id, batches)
        const arr = batches.get(r.user_id)
        if (arr) arr.push(r)
        else batches.set(r.user_id, [r])
      }
      const orgPrefs = await loadOrgPrefs(admin, [...orgs.keys()])

      let recipients = 0
      let sent = 0
      let failed = 0
      let unmarked = 0
      for (const [orgId, batches] of orgs) {
        recipients += batches.size
        let context
        try {
          context = await loadDigestContext(admin, orgId, [...batches.values()].flat())
        } catch {
          failed += batches.size
          continue
        }
        const prefs = orgPrefs.get(orgId)
        for (const rows of batches.values()) {
          const first = rows[0]
          const { items, ids } = buildItems(rows, context, Date.now())
          if (items.length === 0) continue
          const mail = composeDigest({
            mode,
            orgName: first.org_name,
            items,
            locale: toDigestLocale(prefs?.locale),
            timeZone: prefs?.timezone ?? 'Europe/Paris',
            appUrl: APP_URL,
          })
          try {
            const key = await digestMailKey(orgId, first.user_id, ids)
            const outcome = await sendDigest(async () => await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'Idempotency-Key': key,
              },
              body: JSON.stringify({ from: MAIL_FROM, to: [first.email], ...mail }),
              signal: AbortSignal.timeout(15000),
            }))
            if (outcome === 'failed') { failed++; continue }
            if (outcome === 'sent') sent++
            for (const part of chunks(ids)) {
              const { error: markError } = await admin.from('org_notifications')
                .update({ emailed_at: new Date().toISOString() })
                .in('id', part)
              if (markError) unmarked++
            }
          } catch {
            failed++
          }
        }
      }

      if (failed > 0) await opsAlert('org-digest', `${failed} courriel(s) de notification non envoye(s) sur ${recipients} (${mode})`)
      if (unmarked > 0) await opsAlert('org-digest', `envoi non trace (emailed_at) : ${unmarked} paquet(s), doublon possible au prochain passage (${mode})`)
      return json({ mode, recipients, sent, failed }, 200)
    },
  })
})
