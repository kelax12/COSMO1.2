// ═══════════════════════════════════════════════════════════════════
// Des notifications brutes aux lignes d'UN destinataire, droits appliqués.
// Aucun import Deno : exécuté par vitest.
// ═══════════════════════════════════════════════════════════════════

import { activeMember, readableProjectIds, type AccessSnapshot } from './org-mail-access.ts'
import { loadAccess, selectIn, type MailDb } from './org-mail-data.ts'
import type { DigestItem } from './org-digest-text.ts'

/** Ligne de `org_notifications_to_email` (les noms qu'elle rend ne sont PAS repris). */
export interface DigestSourceRow {
  notification_id: string
  user_id: string
  kind: string
  actor_name: string | null
  created_at: string
}

interface NotificationRef {
  id: string
  task_id: string | null
  project_id: string | null
  meta: { to?: unknown; health?: unknown } | null
}

interface TaskRef {
  id: string
  name: string
  project_id: string
  status: string
  validator_id: string | null
  deleted_at: string | null
}

export interface DigestContext {
  refs: Map<string, NotificationRef>
  tasks: Map<string, TaskRef>
  projects: Map<string, { id: string; name: string; team_id: string | null }>
  access: AccessSnapshot
}

export async function loadDigestContext(db: MailDb, orgId: string, rows: DigestSourceRow[]): Promise<DigestContext> {
  const refs = await selectIn<NotificationRef>(
    db, 'org_notifications', 'id, task_id, project_id, meta', 'id', rows.map((r) => r.notification_id), orgId,
  )
  const tasks = await selectIn<TaskRef>(
    db, 'team_tasks', 'id, name, project_id, status, validator_id, deleted_at', 'id',
    refs.flatMap((r) => (r.task_id ? [r.task_id] : [])), orgId,
  )
  const projects = await selectIn<{ id: string; name: string; team_id: string | null }>(
    db, 'team_projects', 'id, name, team_id', 'id',
    [...tasks.map((t) => t.project_id), ...refs.flatMap((r) => (r.project_id ? [r.project_id] : []))], orgId,
  )
  const access = await loadAccess(db, orgId, rows.map((r) => r.user_id), projects)
  return {
    refs: new Map(refs.map((r) => [r.id, r])),
    tasks: new Map(tasks.map((t) => [t.id, t])),
    projects: new Map(projects.map((p) => [p.id, p])),
    access,
  }
}

/**
 * Les lignes du courriel d'un destinataire, et les notifications qu'elles
 * couvrent. Qui n'est plus membre actif ne reçoit que l'avis de son retrait.
 */
export function buildItems(
  rows: DigestSourceRow[],
  ctx: DigestContext,
  nowMs: number,
): { items: DigestItem[]; ids: string[] } {
  const userId = rows[0]?.user_id ?? ''
  const active = activeMember(userId, ctx.access.members, nowMs) !== null
  const readable = readableProjectIds(userId, ctx.access, nowMs)
  const kept = active ? rows : rows.filter((r) => r.kind === 'org_removed')
  const items = kept.map((r): DigestItem => {
    const ref = ctx.refs.get(r.notification_id)
    const task = ref?.task_id ? ctx.tasks.get(ref.task_id) : undefined
    // Corbeille (mig. 152) : une tâche supprimée n'est plus lisible.
    const taskOk = !!task && !task.deleted_at && readable.has(task.project_id)
    const projectId = taskOk ? task.project_id : ref?.task_id ? null : ref?.project_id
    const project = projectId && readable.has(projectId) ? ctx.projects.get(projectId) : undefined
    const statusTo = typeof ref?.meta?.to === 'string' ? ref.meta.to : null
    return {
      kind: r.kind,
      actorName: active ? r.actor_name : null,
      createdAt: r.created_at,
      task: taskOk ? { id: task.id, name: task.name } : null,
      project: project ? { id: project.id, name: project.name } : null,
      statusTo,
      health: typeof ref?.meta?.health === 'string' ? ref.meta.health : null,
      needsValidation: taskOk && r.kind === 'status_changed' && statusTo === 'review'
        && task.status === 'review' && task.validator_id === userId,
    }
  })
  return { items, ids: kept.map((r) => r.notification_id) }
}
