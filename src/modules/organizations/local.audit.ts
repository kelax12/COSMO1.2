// ═══════════════════════════════════════════════════════════════════
// ORGANIZATIONS · Journal d'audit, mode démo (localStorage)
//
// Miroir des triggers du journal `org_audit_log` (mig. 162, 190, 219) : chaque dépôt
// démo appelle `appendDemoAudit` là où la base écrirait une ligne, avec la
// même action, le même `targetType` et le même `meta`. Module feuille : il
// n'importe aucun dépôt, pour que tous puissent l'importer sans cycle.
// ═══════════════════════════════════════════════════════════════════

import { readJsonArray, writeJsonOrThrow } from '@/lib/safe-json';
import type { AuditEntry } from './governance.types';

export const DEMO_AUDIT_KEY = 'cosmo_org_audit_log';
const DEMO_ACTOR_ID = 'demo-user';
/** Borne du stockage démo (la base purge à un an, la démo au nombre). */
const DEMO_AUDIT_MAX = 500;

export type StoredAuditEntry = AuditEntry & { orgId: string };

export interface DemoAuditInput {
  orgId: string;
  action: string;
  targetType: 'member' | 'team' | 'project' | 'task' | 'role' | 'org';
  targetId?: string | null;
  targetUserId?: string | null;
  meta?: Record<string, unknown> | null;
}

export const readDemoAudit = (): StoredAuditEntry[] => readJsonArray<StoredAuditEntry>(DEMO_AUDIT_KEY) ?? [];

/** Ajoute une entrée en tête ; ne lève jamais : un journal plein ne bloque pas le geste. */
export function appendDemoAudit(input: DemoAuditInput): void {
  const entry: StoredAuditEntry = {
    id: crypto.randomUUID(),
    orgId: input.orgId,
    actorId: DEMO_ACTOR_ID,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId ?? null,
    targetUserId: input.targetUserId ?? null,
    meta: input.meta ?? null,
    createdAt: new Date().toISOString(),
  };
  try {
    writeJsonOrThrow(DEMO_AUDIT_KEY, [entry, ...readDemoAudit()].slice(0, DEMO_AUDIT_MAX));
  } catch {
    // Stockage plein : le geste a eu lieu, seule sa trace manque.
  }
}
