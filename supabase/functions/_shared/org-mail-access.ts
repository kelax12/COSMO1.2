// ═══════════════════════════════════════════════════════════════════
// Ce qu'un destinataire d'e-mail a le DROIT de lire, au moment de l'envoi.
// Module PUR : exécuté par vitest (`src/org-digest-mail.test.ts`).
// ═══════════════════════════════════════════════════════════════════
//
// Les fonctions lisent en service_role : ni la RLS ni `auth.uid()` ne les
// protègent. Elles refont ici la règle de `my_team_project_ids` (mig. 243),
// qui vaut pour les projets ET leurs tâches.
//
// 🔴 VOLONTAIREMENT PLUS STRICTE que la base : la branche « équipes de mes
// subordonnés » n'est pas reprise. Une erreur dans ce sens retire un nom d'un
// e-mail ; l'erreur inverse le divulguerait. Une règle élargie en base ne
// casse donc rien ; une règle RÉTRÉCIE doit être reportée ici (le témoin
// de `org-edge-functions.guard.test.ts` compare le corps SQL).

import { membershipIsActive, type MembershipState } from './org-membership.ts'

export interface AccessMember extends MembershipState {
  user_id: string
  role: string
}

export interface AccessSnapshot {
  members: AccessMember[]
  teamMembers: { team_id: string; user_id: string }[]
  projects: { id: string; team_id: string | null }[]
  projectTeams: { project_id: string; team_id: string }[]
  projectMembers: { project_id: string; user_id: string }[]
}

export function activeMember(userId: string, members: AccessMember[], nowMs: number): AccessMember | null {
  const m = members.find((x) => x.user_id === userId)
  return m && membershipIsActive(m, nowMs) ? m : null
}

/** Les projets de l'instantané que `userId` peut lire. */
export function readableProjectIds(userId: string, s: AccessSnapshot, nowMs: number): Set<string> {
  const me = activeMember(userId, s.members, nowMs)
  if (!me) return new Set()
  const myTeams = new Set(s.teamMembers.filter((t) => t.user_id === userId).map((t) => t.team_id))
  const out = new Set<string>()
  for (const p of s.projects) {
    if (me.role === 'admin' || p.team_id === null || myTeams.has(p.team_id)) out.add(p.id)
  }
  const known = new Set(s.projects.map((p) => p.id))
  for (const l of s.projectTeams) if (myTeams.has(l.team_id) && known.has(l.project_id)) out.add(l.project_id)
  for (const l of s.projectMembers) if (l.user_id === userId && known.has(l.project_id)) out.add(l.project_id)
  return out
}
