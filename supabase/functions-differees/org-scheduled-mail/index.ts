// ═══════════════════════════════════════════════════════════════════
// E-mails programmés de l'entreprise : point du lundi (K1), rapport (J3).
//
// NON ACTIVÉE : sans la mig. 280, la table n'existe pas et la fonction répond
// `not_enabled` ; sans la mig. 281, personne ne l'appelle ; sans abonnement,
// aucun e-mail. Les trois se trouvent dans `supabase/migration-differee/`.
// ═══════════════════════════════════════════════════════════════════
//
// ── DROITS ─────────────────────────────────────────────────────────
// Revérifiés à CHAQUE envoi : un abonnement ne donne aucun droit. Lecture en
// échec : rien ne part.
//
// ── PAS DE DOUBLE ENVOI ────────────────────────────────────────────
// Bail du job, puis une ligne `org_mail_sends (abonnement, période)` posée
// AVANT l'envoi et rendue seulement sur un refus net ou une erreur avant
// l'appel (`_shared/org-mail-send.ts`). Un délai dépassé la garde : perdre un
// envoi plutôt que d'en faire deux. Une réservation restée sans issue plus
// d'une heure est signalée, une fois.
//
// ❌ Pas d'expéditeur par défaut, pas de garde conditionnée à son propre
//    secret, pas de corps de fournisseur relayé.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { opsAlert } from '../_shared/alert.ts'
import { withCronLease } from '../_shared/cron-lease.ts'
import { sameSecret } from '../_shared/same-secret.ts'
import { loadOrgPrefs, readAll, selectIn } from '../_shared/org-mail-data.ts'
import { activeMember } from '../_shared/org-mail-access.ts'
import { addDays, localNow, zonedDayStart, type MailKind, type Period } from '../_shared/org-schedule.ts'
import {
  claimKey, dueSubscriptions, scheduledMailKey, sendClaimed, shuffled, windowClosing,
} from '../_shared/org-mail-send.ts'
import { composeMonday, summarizeMonday, type MondayData, type MondayProject, type MondayTask } from '../_shared/org-monday.ts'
import { canReceiveReport, composeReport, summarizeReport, type ReportDay } from '../_shared/org-report-mail.ts'
import type { OrgMail } from '../_shared/org-mail-layout.ts'

const APP_URL = Deno.env.get('APP_URL') ?? 'https://thecosmo.app'
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const MAIL_FROM = Deno.env.get('BUG_REPORT_FROM')
const CRON_SECRET = Deno.env.get('CRON_SECRET')
/** Plafond par exécution ; le reste part au passage suivant de la fenêtre. */
const MAX_PER_RUN = 200
/** La plateforme coupe la fonction à 150 secondes : on s'arrête avant. */
const RUN_BUDGET_MS = 100_000
const STALE_CLAIM_MS = 60 * 60_000

interface Subscription {
  id: string
  org_id: string
  user_id: string
  kind: MailKind
  team_id: string | null
  unsubscribe_token: string
  created_at: string
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

type Admin = ReturnType<typeof createClient>

interface Member {
  user_id: string
  role: string
  suspended_at: string | null
  access_expires_at: string | null
}

async function displayNames(admin: Admin, ids: string[]): Promise<Map<string, string>> {
  const rows = await selectIn<{ id: string; display_name: string | null; email: string | null }>(
    admin, 'profiles', 'id, display_name, email', 'id', ids,
  )
  return new Map(rows.map((p) => [p.id, p.display_name || p.email?.split('@')[0] || '']))
}

async function loadMonday(admin: Admin, sub: Subscription, period: Period, timeZone: string): Promise<MondayData> {
  const orgId = sub.org_id
  const projects = await readAll<MondayProject>(() =>
    admin.from('team_projects')
      .select('id, name, status, health, due_date')
      .eq('org_id', orgId).is('archived_at', null).eq('is_template', false).order('id'))
  const columns = 'id, name, project_id, status, completed, completed_at, deadline, estimated_time, assignee_ids, validator_id'
  const since = new Date(zonedDayStart(addDays(period.from, -7), timeZone)).toISOString()
  const open = await readAll<MondayTask>(() =>
    admin.from('team_tasks').select(columns).eq('org_id', orgId).is('deleted_at', null).eq('completed', false).order('id'))
  const done = await readAll<MondayTask>(() =>
    admin.from('team_tasks').select(columns).eq('org_id', orgId).is('deleted_at', null).eq('completed', true)
      .gte('completed_at', since).order('id'))
  const dependencies = await readAll<{ task_id: string; depends_on_id: string }>(() =>
    admin.from('team_task_dependencies').select('task_id, depends_on_id').eq('org_id', orgId).order('task_id').order('depends_on_id'))
  const members = await readAll<Member>(() =>
    admin.from('organization_members').select('user_id, role, suspended_at, access_expires_at').eq('org_id', orgId).order('user_id'))
  const requests = await readAll<{ id: string; user_id: string }>(() =>
    admin.from('organization_join_requests').select('id, user_id').eq('org_id', orgId)
      .is('accepted_at', null).is('rejected_at', null).order('id'))
  const mentions = await readAll<{ task_id: string | null; actor_id: string | null }>(() =>
    admin.from('org_notifications').select('task_id, actor_id').eq('org_id', orgId).eq('user_id', sub.user_id)
      .eq('kind', 'mention').is('read_at', null).order('created_at', { ascending: false }).order('id'))
  const active = members.filter((m) => activeMember(m.user_id, members, Date.now()))
  const names = await displayNames(admin, [...active.map((m) => m.user_id), ...requests.map((r) => r.user_id)])
  return {
    projects,
    tasks: [...open, ...done],
    dependencies,
    members: active.map((m) => ({ userId: m.user_id, name: names.get(m.user_id) ?? '' })),
    joinRequests: requests.map((r) => ({ id: r.id, name: names.get(r.user_id) || null })),
    mentions: mentions.flatMap((m) => (m.task_id ? [{ taskId: m.task_id, actorName: null }] : [])),
  }
}

/** Le courriel de cet abonnement, ou `null` s'il n'y a pas le droit ou rien à dire. */
async function buildMail(
  admin: Admin,
  sub: Subscription,
  period: Period,
  orgName: string,
  locale: string,
  timeZone: string,
  unsubscribeUrl: string,
): Promise<OrgMail | null> {
  const { data: member, error } = await admin.from('organization_members')
    .select('role, suspended_at, access_expires_at').eq('org_id', sub.org_id).eq('user_id', sub.user_id).maybeSingle()
  if (error) throw new Error('org_mail_read_failed')
  const row = member as Omit<Member, 'user_id'> | null

  if (sub.kind === 'monday') {
    // Administrateur actif seulement : il lit tous les projets de l'organisation.
    if (!row || row.role !== 'admin' || !activeMember(sub.user_id, [{ ...row, user_id: sub.user_id }], Date.now())) return null
    const data = await loadMonday(admin, sub, period, timeZone)
    const summary = summarizeMonday(sub.user_id, data, period, localNow(Date.now(), timeZone).day, timeZone)
    return composeMonday({ orgName, summary, locale, appUrl: APP_URL, unsubscribeUrl })
  }

  let team: { name: string; created_by: string | null } | null = null
  let isLead = false
  if (sub.team_id) {
    const found = await admin.from('org_teams').select('name, created_by').eq('id', sub.team_id).eq('org_id', sub.org_id).maybeSingle()
    const lead = await admin.from('org_team_members').select('is_lead').eq('team_id', sub.team_id).eq('user_id', sub.user_id).maybeSingle()
    if (found.error || lead.error) throw new Error('org_mail_read_failed')
    team = found.data as { name: string; created_by: string | null } | null
    if (!team) return null
    isLead = (lead.data as { is_lead: boolean } | null)?.is_lead === true
  }
  const allowed = canReceiveReport(
    { userId: sub.user_id, member: row, teamId: sub.team_id, isLead, teamCreatedBy: team?.created_by ?? null },
    Date.now(),
  )
  if (!allowed) return null
  const days = await readAll<ReportDay>(() => {
    const q = admin.from('org_activity_reports').select('payload').eq('org_id', sub.org_id)
      .gte('day', period.from).lte('day', period.to)
    return (sub.team_id ? q.eq('team_id', sub.team_id) : q.eq('scope', 'org')).order('day')
  })
  // Aucune journée générée : on n'annonce pas « 0 tâche » sans le savoir.
  if (days.length === 0) return null
  return composeReport({
    orgName,
    teamName: team?.name ?? null,
    kind: sub.kind,
    period,
    summary: summarizeReport(days),
    locale,
    appUrl: APP_URL,
    unsubscribeUrl,
  })
}

Deno.serve(async (req) => {
  // Échec fermé : sans secret posé, la fonction refuse tout.
  if (!CRON_SECRET) {
    await opsAlert('org-scheduled-mail', 'CRON_SECRET absent, la fonction refuse tout appel')
    return json({ error: 'cron_secret_not_configured' }, 503)
  }
  if (!sameSecret(req.headers.get('x-cron-secret'), CRON_SECRET)) return json({ error: 'unauthorized' }, 401)
  if (!MAIL_FROM) return json({ error: 'sender_not_configured' }, 503)
  const apiKey = Deno.env.get('RESEND_API_KEY')
  if (!apiKey) return json({ error: 'mail_not_configured' }, 503)

  const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')

  return withCronLease((fn, args) => admin.rpc(fn, args), 'org-scheduled-mail', {
    onBusy: () => json({ skipped: 'already_running' }, 200),
    onError: async () => {
      await opsAlert('org-scheduled-mail', 'bail du job illisible : aucun courriel ce passage')
      return json({ error: 'lease_failed' }, 500)
    },
    work: async () => {
      const started = Date.now()
      const probe = await admin.from('org_mail_subscriptions').select('id').limit(1)
      if (probe.error) {
        // Table absente (mig. 280 non appliquée) : la fonction est inactive.
        if (probe.error.code === '42P01' || probe.error.code === 'PGRST205') return json({ skipped: 'not_enabled' }, 200)
        await opsAlert('org-scheduled-mail', 'lecture des abonnements en echec')
        return json({ error: 'query_failed' }, 500)
      }

      // Réservations restées sans issue : marquées et signalées en une écriture.
      const stale = await admin.from('org_mail_sends')
        .update({ alerted_at: new Date().toISOString() })
        .is('sent_at', null).is('skipped_at', null).is('alerted_at', null)
        .lt('claimed_at', new Date(started - STALE_CLAIM_MS).toISOString())
        .select('subscription_id')
      if (stale.error) await opsAlert('org-scheduled-mail', 'controle des envois interrompus en echec')
      else if (stale.data?.length) {
        await opsAlert('org-scheduled-mail', `${stale.data.length} envoi(s) reserve(s) sans issue connue : a verifier chez le fournisseur`)
      }

      let subs: Subscription[]
      let claimed: Set<string>
      let orgNames: Map<string, string>
      try {
        subs = await readAll<Subscription>(() =>
          admin.from('org_mail_subscriptions')
            .select('id, org_id, user_id, kind, team_id, unsubscribe_token, created_at').order('id'))
        // Une période n'est due qu'un jour : deux jours de réservations suffisent.
        const sends = await readAll<{ subscription_id: string; period_key: string }>(() =>
          admin.from('org_mail_sends').select('subscription_id, period_key')
            .gte('claimed_at', new Date(started - 2 * 86_400_000).toISOString())
            .order('subscription_id').order('period_key'))
        claimed = new Set(sends.map((r) => claimKey(r.subscription_id, r.period_key)))
        const orgs = await selectIn<{ id: string; name: string }>(
          admin, 'organizations', 'id, name', 'id', subs.map((s) => s.org_id))
        orgNames = new Map(orgs.map((o) => [o.id, o.name]))
      } catch {
        await opsAlert('org-scheduled-mail', 'lecture des abonnements en echec')
        return json({ error: 'query_failed' }, 500)
      }
      const prefs = await loadOrgPrefs(admin, [...orgNames.keys()])
      const due = shuffled(dueSubscriptions(subs, claimed, Date.now(), (s) => prefs.get(s.org_id)?.timezone ?? 'Europe/Paris'))

      let sent = 0
      let failed = 0
      let handled = 0
      let next = 0
      for (; next < due.length; next++) {
        if (handled >= MAX_PER_RUN || Date.now() - started >= RUN_BUDGET_MS) break
        const { sub, period, timeZone } = due[next]
        const orgName = orgNames.get(sub.org_id)
        if (!orgName) continue
        const locale = prefs.get(sub.org_id)?.locale ?? 'fr'
        const row = () => ({ subscription_id: sub.id, period_key: period.key })
        try {
          const claim = await admin.from('org_mail_sends').insert(row())
          if (claim.error) {
            if (claim.error.code !== '23505') failed++
            continue
          }
          handled++
          const mine = <Q extends { eq: (column: string, value: string) => Q }>(q: Q) =>
            q.eq('subscription_id', sub.id).eq('period_key', period.key)
          const outcome = await sendClaimed({
            prepare: async () => {
              const query = `token=${sub.unsubscribe_token}&lang=${locale}`
              const mail = await buildMail(admin, sub, period, orgName, locale, timeZone, `${APP_URL}/api/unsubscribe?${query}`)
              if (!mail) return null
              const account = await admin.auth.admin.getUserById(sub.user_id)
              const email = account.data?.user?.email
              if (account.error || !email) throw new Error('recipient_unknown')
              return {
                from: MAIL_FROM,
                to: [email],
                ...mail,
                headers: {
                  'List-Unsubscribe': `<${SUPABASE_URL}/functions/v1/org-mail-unsubscribe?${query}>`,
                  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
                },
              }
            },
            send: (body) => fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'Idempotency-Key': scheduledMailKey(sub.id, period.key),
              },
              body: JSON.stringify(body),
              signal: AbortSignal.timeout(15000),
            }),
            release: () => mine(admin.from('org_mail_sends').delete()),
            markSent: () => mine(admin.from('org_mail_sends').update({ sent_at: new Date().toISOString() })),
            markSkipped: () => mine(admin.from('org_mail_sends').update({ skipped_at: new Date().toISOString() })),
          })
          if (outcome === 'sent') sent++
          if (outcome === 'failed') failed++
        } catch {
          failed++
        }
      }

      const remaining = due.length - next
      if (due.slice(next).some((d) => windowClosing(Date.now(), d.timeZone))) {
        await opsAlert('org-scheduled-mail', `${remaining} courriel(s) programme(s) non traite(s) avant la fermeture de la fenetre`)
      }

      if (failed > 0) await opsAlert('org-scheduled-mail', `${failed} courriel(s) programme(s) non envoye(s)`)
      return json({ subscriptions: subs.length, sent, failed, remaining }, 200)
    },
  })
})
