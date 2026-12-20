// @vitest-environment jsdom
// Journal d'audit en démo : chaque dépôt démo écrit l'entrée que le trigger
// `write_org_audit` écrirait en base (mig. 162, 190, 219), une seule par geste.
import { beforeEach, describe, expect, it } from 'vitest';
import { readDemoAudit } from './local.audit';
import { LocalStorageOrgGovernanceRepository } from './governance.local.repository';
import { LocalStorageOrganizationsRepository, DEMO_ORG_ID } from './local.repository';
import { LocalStorageOrgRolesRepository } from './roles.local.repository';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { LocalStorageOrgTeamsRepository } from '@/modules/org-teams/local.repository';
import { projectAuditEntries } from '@/modules/team-projects/local.project-audit';

const actions = () => readDemoAudit().map((e) => e.action);

describe('journal d\'audit démo', () => {
  beforeEach(() => localStorage.clear());

  it('équipes : création, renommage, membre, responsable, suppression', async () => {
    const teams = new LocalStorageOrgTeamsRepository();
    const team = await teams.createTeam(DEMO_ORG_ID, { name: 'Alpha' });
    await teams.updateTeam(team.id, { name: 'Beta' });
    await teams.updateTeam(team.id, { color: 'red' });
    await teams.addTeamMember(team.id, DEMO_ORG_ID, 'u-1');
    await teams.setTeamLead(team.id, 'u-1', true);
    await teams.setTeamLead(team.id, 'u-1', true);
    await teams.removeTeamMember(team.id, 'u-1');
    await teams.deleteTeam({ teamId: team.id, targetTeamId: null, archiveProjects: false });
    expect(actions().reverse()).toEqual([
      'team.created', 'team.renamed', 'team.member_added', 'team.lead_granted', 'team.member_removed', 'team.deleted',
    ]);
    const renamed = readDemoAudit().find((e) => e.action === 'team.renamed');
    expect(renamed?.meta).toEqual({ from: 'Alpha', to: 'Beta' });
    expect(renamed?.orgId).toBe(DEMO_ORG_ID);
  });

  it('projets et tâches : création, archivage, corbeille', async () => {
    const projects = new LocalStorageTeamProjectsRepository();
    const p = await projects.createProject(DEMO_ORG_ID, { name: 'Lancement' });
    await projects.updateProject(p.id, { archived: true });
    const task = (await projects.getTasks(DEMO_ORG_ID))[0];
    await projects.deleteTask(task.id);
    await projects.restoreTask(task.id);
    expect(actions().reverse()).toEqual(['project.created', 'project.archived', 'task.trashed', 'task.restored']);
  });

  it('un projet modifié sans champ suivi n\'écrit rien', () => {
    const p = { orgId: 'o', id: 'p', name: 'x', archivedAt: null, teamId: 't', ownerId: null, status: 'active' as const };
    expect(projectAuditEntries(p, { ...p, name: 'y' })).toEqual([]);
    expect(projectAuditEntries(p, { ...p, ownerId: 'u' }).map((e) => e.action)).toEqual(['project.owner_changed']);
  });

  it('rôles personnalisés : création, attribution, prolongation, retrait', async () => {
    const roles = new LocalStorageOrgRolesRepository();
    const member = (await new LocalStorageOrganizationsRepository().getMembers(DEMO_ORG_ID))
      .find((m) => m.role !== 'admin')!;
    const role = await roles.createRole(DEMO_ORG_ID, { name: 'Relecteur', color: 'blue', grantedKeys: [], assignTargets: [] });
    await roles.assignRole({ orgId: DEMO_ORG_ID, roleId: role.id, userId: member.userId, endsAt: null });
    await roles.assignRole({ orgId: DEMO_ORG_ID, roleId: role.id, userId: member.userId, endsAt: '2027-01-01T00:00:00Z' });
    const a = (await roles.getAssignments(DEMO_ORG_ID)).find((x) => x.roleId === role.id)!;
    await roles.revokeAssignment(a.id);
    expect(actions().reverse()).toEqual(['role.created', 'role.assigned', 'role.extended', 'role.revoked']);
  });

  it('un départ écrit UNE entrée member.removed', async () => {
    const member = (await new LocalStorageOrganizationsRepository().getMembers(DEMO_ORG_ID))
      .find((m) => m.role !== 'admin')!;
    await new LocalStorageOrgGovernanceRepository().offboardMember({ orgId: DEMO_ORG_ID, userId: member.userId, mode: 'remove' });
    expect(actions().filter((x) => x.startsWith('member.'))).toEqual(['member.removed']);
    const read = await new LocalStorageOrgGovernanceRepository().getAuditLog(DEMO_ORG_ID, { actionPrefix: 'member.' });
    expect(read).toHaveLength(1);
  });
});
