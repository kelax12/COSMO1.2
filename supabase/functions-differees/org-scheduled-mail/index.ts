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
// AVANT l'envoi et retirée si le fournisseur refuse. Une panne entre les deux
// perd un envoi plutôt que d'en faire deux.
//
// ❌ Pas d'expéditeur par défaut, pas de garde conditionnée à son propre
//    secret, pas de corps de fournisseur relayé.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { opsAlert } from '../_shared/alert.ts'
import { withCronLease } from '../_shared/cron-lease.ts'
import { loadOrgPrefs, readAll, selectIn } from '../_shared/org-mail-data.ts'
import { activeMember } from '../_shared/org-mail-access.ts'
import { addDays, duePeriod, localNow, zonedDayStart, type MailKind, type Period } from '../_shared/org-schedule.ts'
import { composeMonday, summarizeMonday, type MondayData, type MondayProject, type MondayTask } from '../_shared/org-monday.ts'
import { canReceiveReport, composeReport, summarizeReport, type ReportDay } from '../_shared/org-report-mail.ts'
import type { OrgMail } from '../_shared/org-mail-layout.ts'

const APP_URL = Deno.env.get('APP_URL') ?? 'https://thecosmo.app'
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const MAIL_FROM = Deno.env.get('BUG_REPORT_FROM')
const CRON_SECRET = Deno.env.get('CRON_SECRET')
/** Plafond par exécution ; le reste part au passage suivant de la fenêtre. */
const MAX_PER_RUN = 200

interface Subscription {
  id: string
  org_id: string
  user_id: string
  kind: MailKind
  team_id: string | null
  unsubscribe_token: string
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
      .select('id, name, status, health, due_date, health_updated_at')
      .eq('org_id', orgId).is('archived_at', null).eq('is_template', false).order('id'))
  const columns = 'id, name, project_id, status, completed, completed_at, deadline, estimated_time, assignee_ids, validator_id'
  const since = new Date(zonedDayStart(addDays(period.from, -7), timeZone)).toISOString()
  const open = await readAll<MondayTask>(() =>
    admin.from('team_tasks').select(columns).eq('org_id', orgId).is('deleted_at', null).eq('completed', false).order('id'))
  const done = await readAll<MondayTask>(() =>
    admin.from('team_tasks').select(columns).eq('org_id', orgId).is('deleted_at', null).eq('completed', true)
      .gte('completed_at', since).order('id'))
  const dependencies = await readAll<{ task_id: string; depends_on_id: string }>(() =>
    admin.from('team_task_dependencies').select('task_id, depends_on_id').eq('org_id', orgId).order('task_id'))
  const members = await readAll<Member>(() =>
    admin.from('organization_members').select('user_id, role, suspended_at, access_expires_at').eq('org_id', orgId).order('user_id'))
  const requests = await readAll<{ id: string; user_id: string }>(() =>
    admin.from('organization_join_requests').select('id, user_id').eq('org_id', orgId)
      .is('accepted_at', null).is('rejected_at', null).order('id'))
  const mentions = await readAll<{ task_id: string | null; actor_id: string | null }>(() =>
    admin.from('org_notifications').select('task_id, actor_id').eq('org_id', orgId).eq('user_id', sub.user_id)
      .eq('kind', 'mention').is('read_at', null).order('created_at', { ascending: false }))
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
  if (req.headers.get('x-cron-secret') !== CRON_SECRET) return json({ error: 'unauthorized' }, 401)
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
      const { data, error } = await admin.from('org_mail_subscriptions')
        .select('id, org_id, user_id, kind, team_id, unsubscribe_token').order('id').limit(5000)
      if (error) {
        // Table absente (mig. 280 non appliquée) : la fonction est inactive.
        if (error.code === '42P01' || error.code === 'PGRST205') return json({ skipped: 'not_enabled' }, 200)
        await opsAlert('org-scheduled-mail', 'lecture des abonnements en echec')
        return json({ error: 'query_failed' }, 500)
      }
      const subs = (data ?? []) as Subscription[]
      const orgIds = [...new Set(subs.map((s) => s.org_id))]
      const prefs = await loadOrgPrefs(admin, orgIds)
      let orgNames: Map<string, string>
      try {
        const orgs = await selectIn<{ id: string; name: string }>(admin, 'organizations', 'id, name', 'id', orgIds)
        orgNames = new Map(orgs.map((o) => [o.id, o.name]))
      } catch {
        await opsAlert('org-scheduled-mail', 'lecture des organisations en echec')
        return json({ error: 'query_failed' }, 500)
      }

      let sent = 0
      let failed = 0
      for (const sub of subs) {
        if (sent + failed >= MAX_PER_RUN) break
        const pref = prefs.get(sub.org_id)
        const timeZone = pref?.timezone ?? 'Europe/Paris'
        const period = duePeriod(sub.kind, Date.now(), timeZone)
        const orgName = orgNames.get(sub.org_id)
        if (!period || !orgName) continue
        try {
          const claimed = await admin.from('org_mail_sends').insert({ subscription_id: sub.id, period_key: period.key })
          if (claimed.error) {
            if (claimed.error.code !== '23505') failed++
            continue
          }
          const release = () => admin.from('org_mail_sends').delete().eq('subscription_id', sub.id).eq('period_key', period.key)
          let delivered = false
          try {
            const query = `token=${sub.unsubscribe_token}&lang=${pref?.locale ?? 'fr'}`
            const mail = await buildMail(admin, sub, period, orgName, pref?.locale ?? 'fr', timeZone, `${APP_URL}/api/unsubscribe?${query}`)
            // Pas le droit, ou rien à dire : la période reste réservée.
            if (!mail) continue
            const account = await admin.auth.admin.getUserById(sub.user_id)
            const email = account.data?.user?.email
            if (account.error || !email) throw new Error('recipient_unknown')
            const res = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                from: MAIL_FROM,
                to: [email],
                ...mail,
                headers: {
                  'List-Unsubscribe': `<${SUPABASE_URL}/functions/v1/org-mail-unsubscribe?${query}>`,
                  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
                },
              }),
              signal: AbortSignal.timeout(15000),
            })
            if (!res.ok) throw new Error('send_failed')
            delivered = true
            sent++
            await admin.from('org_mail_sends').update({ sent_at: new Date().toISOString() })
              .eq('subscription_id', sub.id).eq('period_key', period.key)
          } catch (e) {
            if (!delivered) await release()
            throw e
          }
        } catch {
          failed++
        }
      }

      if (failed > 0) await opsAlert('org-scheduled-mail', `${failed} courriel(s) programme(s) non envoye(s)`)
      return json({ subscriptions: subs.length, sent, failed }, 200)
    },
  })
})
