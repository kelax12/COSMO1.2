// ═══════════════════════════════════════════════════════════════════
// TEAM PROJECTS · Journal d'audit, mode démo
//
// Miroir des triggers de `team_projects` (mig. 162, 190) : on compare le
// projet avant et après une modification et on écrit une entrée par champ
// suivi, avec le même `meta` que la base.
// ═══════════════════════════════════════════════════════════════════

import { appendDemoAudit, type DemoAuditInput } from '@/modules/organizations/local.audit';
import type { TeamProject } from './types';

type Tracked = Pick<TeamProject, 'orgId' | 'id' | 'name' | 'archivedAt' | 'teamId' | 'ownerId' | 'status'> & {
  health?: TeamProject['health'];
};

/** Entrées qu'un passage de `before` à `after` écrit (pur, testable). */
export function projectAuditEntries(before: Tracked, after: Tracked): DemoAuditInput[] {
  const base = { orgId: after.orgId, targetType: 'project' as const, targetId: after.id };
  const out: DemoAuditInput[] = [];
  if (!!before.archivedAt !== !!after.archivedAt) {
    out.push({ ...base, action: after.archivedAt ? 'project.archived' : 'project.restored', meta: { name: after.name } });
  }
  if (before.teamId !== after.teamId) {
    out.push({ ...base, action: 'project.visibility_changed', meta: { name: after.name, from: before.teamId, to: after.teamId } });
  }
  if (before.ownerId !== after.ownerId) {
    out.push({
      ...base, action: 'project.owner_changed', targetUserId: after.ownerId,
      meta: { name: after.name, from: before.ownerId, to: after.ownerId },
    });
  }
  if (before.status !== after.status) {
    out.push({ ...base, action: 'project.status_changed', meta: { name: after.name, from: before.status, to: after.status } });
  }
  if ((before.health ?? null) !== (after.health ?? null)) {
    out.push({
      ...base, action: 'project.health_changed',
      meta: { name: after.name, from: before.health ?? null, to: after.health ?? null },
    });
  }
  return out;
}

export function auditProjectChange(before: Tracked, after: Tracked): void {
  projectAuditEntries(before, after).forEach(appendDemoAudit);
}

export function auditTask(orgId: string, action: 'task.trashed' | 'task.restored' | 'task.deleted', task: { id: string; name: string }): void {
  appendDemoAudit({ orgId, action, targetType: 'task', targetId: task.id, meta: { name: task.name.slice(0, 120) } });
}
