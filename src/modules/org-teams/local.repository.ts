// ═══════════════════════════════════════════════════════════════════
// ORG-TEAMS MODULE - LocalStorage Repository (mode démo)
// ═══════════════════════════════════════════════════════════════════
//
// Seeds Nova Studio : 2 équipes (« Design » avec Marie/Sophie/Camille,
// « Dev » avec Jean/Lucas). Rechargées à chaque loginDemo().

import { IOrgTeamsRepository } from './repository';
import { OrgTeam, OrgTeamMember, CreateOrgTeamInput, UpdateOrgTeamInput, TeamDeletionImpact, DeleteTeamInput } from './types';
import { ORG_TEAMS_STORAGE_KEY, ORG_TEAM_MEMBERS_STORAGE_KEY } from './constants';
import { TEAM_PROJECTS_STORAGE_KEY } from '@/modules/team-projects/constants';
import { TEAM_OKRS_STORAGE_KEY } from '@/modules/team-okrs/constants';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { LocalStorageTeamOKRsRepository } from '@/modules/team-okrs/local.repository';
import { makeApiError } from '@/lib/normalizeApiError';
import { safeGetItem, safeSetItem, writeJsonOrThrow } from '@/lib/safe-json';
import { appendDemoAudit } from '@/modules/organizations/local.audit';
import { DEMO_USER_ID, DEMO_TEAMS, DEMO_TEAM_MEMBERS } from './local.seed';

/** Forme minimale lue dans le stockage démo des projets et des OKR (mig. 151). */
interface StoredProject { teamId?: string | null; archivedAt?: string | null }
interface StoredOkr { teamIds?: string[] }

/** Lit un tableau JSON du stockage démo, `[]` s'il est absent ou illisible. */
function readArray<T>(key: string): T[] {
  try {
    const parsed = JSON.parse(safeGetItem(key) ?? '[]');
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function readOrSeed<T>(key: string, seed: T): T {
  const data = safeGetItem(key);
  if (!data) {
    const clone = JSON.parse(JSON.stringify(seed)) as T;
    safeSetItem(key, JSON.stringify(clone));
    return clone;
  }
  try {
    return JSON.parse(data) as T;
  } catch {
    const clone = JSON.parse(JSON.stringify(seed)) as T;
    safeSetItem(key, JSON.stringify(clone));
    return clone;
  }
}

export class LocalStorageOrgTeamsRepository implements IOrgTeamsRepository {
  private getTeamsArray(): OrgTeam[] {
    // `description` (mig. 163) manque aux équipes écrites avant elle.
    return readOrSeed<OrgTeam[]>(ORG_TEAMS_STORAGE_KEY, DEMO_TEAMS).map((t) => ({ ...t, description: t.description ?? null }));
  }
  private saveTeams(teams: OrgTeam[]): void {
    writeJsonOrThrow(ORG_TEAMS_STORAGE_KEY, teams);
  }
  private getMembershipsArray(): OrgTeamMember[] {
    return readOrSeed<OrgTeamMember[]>(ORG_TEAM_MEMBERS_STORAGE_KEY, DEMO_TEAM_MEMBERS);
  }
  private saveMemberships(m: OrgTeamMember[]): void {
    writeJsonOrThrow(ORG_TEAM_MEMBERS_STORAGE_KEY, m);
  }

  async getTeams(orgId: string): Promise<OrgTeam[]> {
    return this.getTeamsArray().filter((t) => t.orgId === orgId);
  }

  async getTeamMembers(orgId: string): Promise<OrgTeamMember[]> {
    return this.getMembershipsArray().filter((m) => m.orgId === orgId);
  }

  async createTeam(orgId: string, input: CreateOrgTeamInput): Promise<OrgTeam> {
    const team: OrgTeam = {
      id: crypto.randomUUID(),
      orgId,
      name: input.name,
      color: input.color ?? 'blue',
      description: null,
      createdBy: DEMO_USER_ID,
      createdAt: new Date().toISOString(),
    };
    this.saveTeams([...this.getTeamsArray(), team]);
    appendDemoAudit({ orgId, action: 'team.created', targetType: 'team', targetId: team.id, meta: { name: team.name } });
    return team;
  }

  async updateTeam(teamId: string, input: UpdateOrgTeamInput): Promise<void> {
    const teams = this.getTeamsArray();
    const before = teams.find((t) => t.id === teamId);
    if (!before) throw makeApiError('team_not_found');
    const newName = input.name?.trim();
    if (newName !== undefined && newName !== before.name) {
      appendDemoAudit({ orgId: before.orgId, action: 'team.renamed', targetType: 'team', targetId: teamId, meta: { from: before.name, to: newName } });
    }
    this.saveTeams(
      teams.map((t) =>
        t.id === teamId
          ? {
              ...t,
              ...(input.name !== undefined ? { name: input.name.trim() } : {}),
              ...(input.color !== undefined ? { color: input.color } : {}),
              ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
            }
          : t,
      ),
    );
  }

  /**
   * Force l'écriture des seeds projets et OKR avant de les lire. Sans ça, une
   * démo qui n'a jamais ouvert l'onglet Projets n'a encore rien en stockage :
   * on lirait `[]`, on l'écrirait, et les projets démo disparaîtraient.
   */
  private async materializeSeeds(teamId: string): Promise<void> {
    const orgId = this.getTeamsArray().find((t) => t.id === teamId)?.orgId;
    if (!orgId) return;
    await new LocalStorageTeamProjectsRepository().getProjects(orgId);
    await new LocalStorageTeamOKRsRepository().getAll(orgId);
  }

  async getDeletionImpact(teamId: string): Promise<TeamDeletionImpact> {
    await this.materializeSeeds(teamId);
    const projects = readArray<StoredProject>(TEAM_PROJECTS_STORAGE_KEY).filter((p) => p.teamId === teamId);
    const okrs = readArray<StoredOkr>(TEAM_OKRS_STORAGE_KEY).filter((o) => o.teamIds?.includes(teamId));
    return {
      activeProjects: projects.filter((p) => !p.archivedAt).length,
      archivedProjects: projects.filter((p) => !!p.archivedAt).length,
      soleOkrs: okrs.filter((o) => o.teamIds?.length === 1).length,
      sharedOkrs: okrs.filter((o) => (o.teamIds?.length ?? 0) > 1).length,
    };
  }

  /**
   * Miroir de `delete_team_with_transfer` (mig. 151) : on déplace, puis on
   * vérifie qu'il ne reste rien, et on n'écrit qu'à la fin. Jamais de
   * `teamId: null` : en démo aussi, supprimer une équipe n'ouvre rien.
   */
  async deleteTeam({ teamId, targetTeamId, archiveProjects }: DeleteTeamInput): Promise<void> {
    const teams = this.getTeamsArray();
    if (!teams.some((t) => t.id === teamId)) throw makeApiError('team_not_found');
    if (targetTeamId === teamId) throw makeApiError('team_transfer_same_team');
    if (targetTeamId && !teams.some((t) => t.id === targetTeamId)) throw makeApiError('team_transfer_target_invalid');
    await this.materializeSeeds(teamId);

    const now = new Date().toISOString();
    const projects = readArray<StoredProject>(TEAM_PROJECTS_STORAGE_KEY).map((p) =>
      targetTeamId && p.teamId === teamId
        ? { ...p, teamId: targetTeamId, archivedAt: archiveProjects ? p.archivedAt ?? now : p.archivedAt }
        : p,
    );
    const okrs = readArray<StoredOkr>(TEAM_OKRS_STORAGE_KEY).map((o) => {
      const ids = o.teamIds ?? [];
      if (!ids.includes(teamId)) return o;
      // Lien vers la cible AVANT le retrait : l'OKR ne passe jamais par « aucune équipe ».
      const withTarget = targetTeamId && !ids.includes(targetTeamId) ? [...ids, targetTeamId] : ids;
      const rest = withTarget.filter((id) => id !== teamId);
      return rest.length > 0 ? { ...o, teamIds: rest } : o;
    });

    const stillBound =
      projects.some((p) => p.teamId === teamId) || okrs.some((o) => o.teamIds?.includes(teamId));
    if (stillBound) throw makeApiError('team_has_dependents');

    writeJsonOrThrow(TEAM_PROJECTS_STORAGE_KEY, projects);
    writeJsonOrThrow(TEAM_OKRS_STORAGE_KEY, okrs);
    this.saveTeams(teams.filter((t) => t.id !== teamId));
    const gone = teams.find((t) => t.id === teamId);
    if (gone) appendDemoAudit({ orgId: gone.orgId, action: 'team.deleted', targetType: 'team', targetId: teamId, meta: { name: gone.name } });
    this.saveMemberships(this.getMembershipsArray().filter((m) => m.teamId !== teamId));
  }

  async addTeamMember(teamId: string, orgId: string, userId: string): Promise<void> {
    const memberships = this.getMembershipsArray();
    if (memberships.some((m) => m.teamId === teamId && m.userId === userId)) return;
    this.saveMemberships([...memberships, { teamId, orgId, userId, isLead: false }]);
    appendDemoAudit({ orgId, action: 'team.member_added', targetType: 'team', targetId: teamId, targetUserId: userId });
  }

  async removeTeamMember(teamId: string, userId: string): Promise<void> {
    const all = this.getMembershipsArray();
    const row = all.find((m) => m.teamId === teamId && m.userId === userId);
    this.saveMemberships(all.filter((m) => m !== row));
    if (row) appendDemoAudit({ orgId: row.orgId, action: 'team.member_removed', targetType: 'team', targetId: teamId, targetUserId: userId });
  }

  async setTeamLead(teamId: string, userId: string, isLead: boolean): Promise<void> {
    // Miroir de la policy UPDATE (mig. 107) : on ne promeut qu'une
    // appartenance existante — jamais de création implicite.
    const all = this.getMembershipsArray();
    const row = all.find((m) => m.teamId === teamId && m.userId === userId);
    if (!row) throw makeApiError('not_allowed');
    this.saveMemberships(all.map((m) => (m === row ? { ...m, isLead } : m)));
    if (row.isLead !== isLead) {
      appendDemoAudit({
        orgId: row.orgId, action: isLead ? 'team.lead_granted' : 'team.lead_revoked',
        targetType: 'team', targetId: teamId, targetUserId: userId,
      });
    }
  }
}
