// ═══════════════════════════════════════════════════════════════════
// Lectures communes aux e-mails d'activité (service_role).
// Aucun import Deno : exécuté par vitest avec un client simulé.
// ═══════════════════════════════════════════════════════════════════
//
// 🔴 Une lecture en échec LÈVE : l'appelant n'envoie pas plutôt que de
// deviner un droit.

import type { AccessSnapshot } from './org-mail-access.ts'

export interface MailQuery {
  select(columns: string): MailQuery
  in(column: string, values: string[]): MailQuery
  eq(column: string, value: string): MailQuery
  order(column: string): MailQuery
  range(from: number, to: number): PromiseLike<{ data: unknown; error: unknown }>
  then: PromiseLike<{ data: unknown; error: unknown }>['then']
}

/** Le strict nécessaire du client Supabase. */
export interface MailDb {
  from(table: string): unknown
}

export const CHUNK = 100
/** `max-rows` de PostgREST : au-delà, la page suivante. */
export const PAGE = 1000

export function chunks<T>(list: T[], size = CHUNK): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

/** Toutes les lignes d'une requête, page par page. */
export async function readAll<T>(
  build: () => { range: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }> },
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1)
    if (error) throw new Error('org_mail_read_failed')
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

/** `select … where column in (ids)`, par paquets, avec filtre d'organisation. */
export async function selectIn<T>(
  db: MailDb,
  table: string,
  columns: string,
  column: string,
  ids: string[],
  orgId?: string,
  /** Seconde clé quand `column` n'est pas unique : sinon une page peut sauter une ligne. */
  tieBreak?: string,
): Promise<T[]> {
  const out: T[] = []
  for (const part of chunks([...new Set(ids)])) {
    out.push(...await readAll<T>(() => {
      const q = (db.from(table) as MailQuery).select(columns).in(column, part)
      const ordered = (orgId ? q.eq('org_id', orgId) : q).order(column)
      return tieBreak ? ordered.order(tieBreak) : ordered
    }))
  }
  return out
}

/** Droits des destinataires sur les projets donnés, dans UNE organisation. */
export async function loadAccess(
  db: MailDb,
  orgId: string,
  userIds: string[],
  projects: { id: string; team_id: string | null }[],
): Promise<AccessSnapshot> {
  const projectIds = projects.map((p) => p.id)
  return {
    projects,
    members: await selectIn(db, 'organization_members', 'user_id, role, suspended_at, access_expires_at', 'user_id', userIds, orgId),
    teamMembers: await selectIn(db, 'org_team_members', 'team_id, user_id', 'user_id', userIds, orgId, 'team_id'),
    projectTeams: await selectIn(db, 'team_project_teams', 'project_id, team_id', 'project_id', projectIds, orgId, 'team_id'),
    projectMembers: await selectIn(db, 'team_project_members', 'project_id, user_id', 'project_id', projectIds, orgId, 'user_id'),
  }
}

export interface OrgPrefs {
  locale: string
  timezone: string
}

/** Langue et fuseau par organisation. Un réglage illisible n'empêche jamais l'envoi. */
export async function loadOrgPrefs(db: MailDb, orgIds: string[]): Promise<Map<string, OrgPrefs>> {
  const out = new Map<string, OrgPrefs>()
  for (const part of chunks(orgIds)) {
    const { data } = await (db.from('org_settings') as MailQuery).select('org_id, locale, timezone').in('org_id', part)
    for (const s of (data ?? []) as { org_id: string; locale: string; timezone: string }[]) {
      out.set(s.org_id, { locale: s.locale, timezone: s.timezone || 'Europe/Paris' })
    }
  }
  return out
}
