// L'endroit exact où mène une notification d'entreprise : la cloche et la boîte
// de réception ouvrent la même chose.
import type { OrgNotification } from '@/modules/organizations';
import { buildOrgLink } from './deep-link.helpers';

/** État de navigation : la tâche s'ouvre sur ses commentaires (`DeepTaskModal`). */
export interface CommentArrival { comments: true }

export function notificationTarget(n: OrgNotification): { to: string; state?: CommentArrival } | null {
  const discussed = n.kind === 'mention' || n.kind === 'comment';
  if (n.taskId) return { to: buildOrgLink('projects', { task: n.taskId }), state: discussed ? { comments: true } : undefined };
  if (n.projectId) return { to: buildOrgLink('projects', { project: n.projectId }, discussed ? { ptab: 'discussion' } : undefined) };
  if (n.krId) return { to: buildOrgLink('okr') };
  if (n.eventId) return { to: '/agenda' };
  if (n.kind === 'role_changed') return { to: buildOrgLink('members') };
  return null;
}
