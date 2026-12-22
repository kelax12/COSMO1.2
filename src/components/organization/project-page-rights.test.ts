import { describe, expect, it } from 'vitest';
import type { TeamProject, TeamProjectMember } from '@/modules/team-projects';
import { projectPageRights } from './project-page-rights';

const project = (over: Partial<TeamProject> = {}) => ({ id: 'p', status: 'active', ownerId: 'boss', ...over }) as TeamProject;
const rights = (role: 'lead' | 'contributor' | 'viewer' | null, over: Partial<Parameters<typeof projectPageRights>[0]> = {}) =>
  projectPageRights({
    project: project(),
    projectMembers: role ? [{ projectId: 'p', userId: 'me', role } as TeamProjectMember] : [],
    currentUserId: 'me', isAdmin: false, canEdit: true, canCreateTask: true, ...over,
  });

describe('projectPageRights', () => {
  it('le lecteur ne crée pas, le contributeur crée même sans task.create', () => {
    expect(rights('viewer').canAddTask).toBe(false);
    expect(rights('contributor', { canCreateTask: false }).canAddTask).toBe(true);
    expect(rights(null, { canCreateTask: false }).canAddTask).toBe(false);
  });

  it('les rôles : responsable ou admin seulement', () => {
    expect(rights('contributor').canManageRoles).toBe(false);
    expect(rights('lead').canManageRoles).toBe(true);
    expect(rights(null, { isAdmin: true }).canManageRoles).toBe(true);
  });

  it('projet archivé : rien ne s’écrit', () => {
    const r = rights('lead', { isAdmin: true, project: project({ archivedAt: '2026-01-01', ownerId: 'me' }) });
    expect([r.canAddTask, r.canManageRoles, r.canCheckin]).toEqual([false, false, false]);
  });

  it('la santé se déclare avec le droit de modifier le projet', () => {
    expect(rights(null).canCheckin).toBe(true);
    expect(rights('lead', { canEdit: false }).canCheckin).toBe(false);
  });
});
