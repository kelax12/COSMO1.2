// ═══════════════════════════════════════════════════════════════════
// ORGANIZATIONS · Rôles personnalisés — mode démo (localStorage, mig. 219)
//
// Rejoue les règles de la base qui se voient à l'écran : nom unique par
// organisation (insensible à la casse), jamais d'attribution à un admin, une
// seule ligne par (rôle, membre), suppression d'un rôle = attributions parties.
// ═══════════════════════════════════════════════════════════════════

import { readJsonArray, writeJsonOrThrow } from '@/lib/safe-json';
import { appendDemoAudit } from './local.audit';
import { makeApiError } from '@/lib/normalizeApiError';
import { ORG_CONFIG_STORAGE_KEYS } from '@/modules/org-config/constants';
import { LocalStorageOrganizationsRepository } from './local.repository';
import type { IOrgRolesRepository } from './roles.repository';
import type { AssignRoleInput, MyOrgRoleAssignment, OrgCustomRole, OrgRoleAssignment, SaveCustomRoleInput } from './roles.types';
import { DEMO_USER_ID, seedRoles, seedAssignments } from './roles.local.seed';

export const ORG_ROLES_STORAGE_KEY = 'cosmo_org_roles';
export const ORG_MEMBER_ROLES_STORAGE_KEY = 'cosmo_org_member_roles';

const readOrSeed = <T>(key: string, seed: () => T[]): T[] => {
  const stored = readJsonArray<T>(key);
  if (stored) return stored;
  const initial = seed();
  writeJsonOrThrow(key, initial);
  return initial;
};

/**
 * Miroir démo du trigger `assign_default_org_role` (mig. 230) : un membre qui
 * arrive reçoit le rôle par défaut de l'organisation, sans limite de durée.
 * Un réglage qui pointe un rôle supprimé ne fait rien (ON DELETE SET NULL).
 */
export const assignDefaultRoleOnJoin = (orgId: string, userId: string): void => {
  const settings = readJsonArray<{ orgId: string; defaultRoleId?: string | null }>(ORG_CONFIG_STORAGE_KEYS.settings) ?? [];
  const roleId = settings.find((x) => x.orgId === orgId)?.defaultRoleId;
  if (!roleId) return;
  if (!readOrSeed(ORG_ROLES_STORAGE_KEY, seedRoles).some((r) => r.id === roleId && r.orgId === orgId)) return;
  const all = readOrSeed(ORG_MEMBER_ROLES_STORAGE_KEY, seedAssignments);
  if (all.some((a) => a.roleId === roleId && a.userId === userId)) return;
  const now = new Date().toISOString();
  writeJsonOrThrow(ORG_MEMBER_ROLES_STORAGE_KEY, [...all, {
    id: crypto.randomUUID(), orgId, roleId, userId, startsAt: now, endsAt: null, grantedBy: DEMO_USER_ID, createdAt: now,
  }]);
};

export class LocalStorageOrgRolesRepository implements IOrgRolesRepository {
  private orgs = new LocalStorageOrganizationsRepository();

  private roles(): OrgCustomRole[] {
    return readOrSeed(ORG_ROLES_STORAGE_KEY, seedRoles);
  }

  private assignments(): OrgRoleAssignment[] {
    return readOrSeed(ORG_MEMBER_ROLES_STORAGE_KEY, seedAssignments);
  }

  private assertNameFree(orgId: string, name: string, exceptId?: string) {
    const wanted = name.trim().toLowerCase();
    if (!wanted) throw makeApiError('invalid_input');
    if (this.roles().some((r) => r.orgId === orgId && r.id !== exceptId && r.name.trim().toLowerCase() === wanted)) {
      throw makeApiError('23505');
    }
  }

  async getRoles(orgId: string): Promise<OrgCustomRole[]> {
    return this.roles()
      .filter((r) => r.orgId === orgId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getAssignments(orgId: string): Promise<OrgRoleAssignment[]> {
    return this.assignments().filter((a) => a.orgId === orgId);
  }

  async getMyAssignments(): Promise<MyOrgRoleAssignment[]> {
    // Même filtre que la production : le seed attribue des rôles à d'AUTRES
    // membres de l'organisation démo, qui ne sortent jamais dans l'export.
    const roles = new Map(this.roles().map((r) => [r.id, r]));
    return this.assignments()
      .filter((a) => a.userId === DEMO_USER_ID)
      .map((a) => ({
        ...a,
        roleName: roles.get(a.roleId)?.name ?? '',
        grantedKeys: roles.get(a.roleId)?.grantedKeys ?? [],
      }));
  }

  async createRole(orgId: string, input: SaveCustomRoleInput): Promise<OrgCustomRole> {
    this.assertNameFree(orgId, input.name);
    const now = new Date().toISOString();
    const role: OrgCustomRole = {
      id: crypto.randomUUID(), orgId, name: input.name.trim(), color: input.color,
      grantedKeys: [...new Set(input.grantedKeys)].sort(),
      assignTargets: [...new Set(input.assignTargets)].sort(),
      createdBy: DEMO_USER_ID, createdAt: now, updatedAt: now,
    };
    writeJsonOrThrow(ORG_ROLES_STORAGE_KEY, [...this.roles(), role]);
    appendDemoAudit({ orgId, action: 'role.created', targetType: 'role', targetId: role.id, meta: { name: role.name } });
    return role;
  }

  async updateRole(roleId: string, input: SaveCustomRoleInput): Promise<void> {
    const all = this.roles();
    const current = all.find((r) => r.id === roleId);
    if (!current) throw makeApiError('not_found');
    this.assertNameFree(current.orgId, input.name, roleId);
    writeJsonOrThrow(ORG_ROLES_STORAGE_KEY, all.map((r) => (r.id === roleId
      ? {
          ...r, name: input.name.trim(), color: input.color,
          grantedKeys: [...new Set(input.grantedKeys)].sort(),
          assignTargets: [...new Set(input.assignTargets)].sort(),
          updatedAt: new Date().toISOString(),
        }
      : r)));
    appendDemoAudit({ orgId: current.orgId, action: 'role.updated', targetType: 'role', targetId: roleId, meta: { name: input.name.trim() } });
  }

  async deleteRole(roleId: string): Promise<void> {
    const gone = this.roles().find((r) => r.id === roleId);
    if (gone) appendDemoAudit({ orgId: gone.orgId, action: 'role.deleted', targetType: 'role', targetId: roleId, meta: { name: gone.name } });
    writeJsonOrThrow(ORG_ROLES_STORAGE_KEY, this.roles().filter((r) => r.id !== roleId));
    writeJsonOrThrow(ORG_MEMBER_ROLES_STORAGE_KEY, this.assignments().filter((a) => a.roleId !== roleId));
  }

  async assignRole(input: AssignRoleInput): Promise<void> {
    const role = this.roles().find((r) => r.id === input.roleId && r.orgId === input.orgId);
    if (!role) throw makeApiError('not_found');
    const target = (await this.orgs.getMembers(input.orgId)).find((m) => m.userId === input.userId);
    if (!target) throw makeApiError('member_not_found');
    if (target.role === 'admin') throw makeApiError('forbidden');

    const now = new Date().toISOString();
    // Un seul rôle par personne : attribuer remplace.
    const all = this.assignments().filter((a) => a.userId !== input.userId || a.orgId !== input.orgId || a.roleId === input.roleId);
    const existing = all.find((a) => a.roleId === input.roleId && a.userId === input.userId);
    const next: OrgRoleAssignment[] = existing
      ? all.map((a) => (a.id === existing.id ? { ...a, startsAt: now, endsAt: input.endsAt } : a))
      : [...all, {
          id: crypto.randomUUID(), orgId: input.orgId, roleId: input.roleId, userId: input.userId,
          startsAt: now, endsAt: input.endsAt, grantedBy: DEMO_USER_ID, createdAt: now,
        }];
    writeJsonOrThrow(ORG_MEMBER_ROLES_STORAGE_KEY, next);
    const base = { orgId: input.orgId, targetType: 'role' as const, targetId: role.id, targetUserId: input.userId };
    appendDemoAudit(existing
      ? { ...base, action: 'role.extended', meta: { name: role.name, from: existing.endsAt, to: input.endsAt } }
      : { ...base, action: 'role.assigned', meta: { name: role.name, endsAt: input.endsAt } });
  }

  async revokeAssignment(assignmentId: string): Promise<void> {
    const all = this.assignments();
    const gone = all.find((a) => a.id === assignmentId);
    writeJsonOrThrow(ORG_MEMBER_ROLES_STORAGE_KEY, all.filter((a) => a.id !== assignmentId));
    if (gone) {
      const name = this.roles().find((r) => r.id === gone.roleId)?.name ?? null;
      appendDemoAudit({
        orgId: gone.orgId, action: 'role.revoked', targetType: 'role',
        targetId: gone.roleId, targetUserId: gone.userId, meta: { name },
      });
    }
  }
}
