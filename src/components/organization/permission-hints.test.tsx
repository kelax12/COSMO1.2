// @vitest-environment jsdom
// Le rôle de projet (mig. 190) compte dans « puis-je modifier cette tâche ? » :
// sans lui, un contributeur voyait grisé ce que la base accepte, et un lecteur
// voyait ouvert ce qu'elle refuse.
import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

const state = vi.hoisted(() => ({ role: undefined as string | undefined, admin: false, editAny: false }));
vi.mock('@/modules/auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
vi.mock('@/modules/organizations', () => ({
  useOrgMembers: () => ({ data: [{ userId: 'me', role: state.admin ? 'admin' : 'member' }] }),
  useMyOrgPermissions: () => ({
    can: {},
    canEditTask: (task: { assigneeIds: string[] }) => state.editAny || state.admin || task.assigneeIds.includes('me'),
    canDeleteTask: () => true,
  }),
}));
vi.mock('@/modules/team-projects', () => ({
  useTeamProjectMembers: () => ({ data: state.role ? [{ projectId: 'p1', userId: 'me', role: state.role }] : [] }),
}));

import { usePermissionHints } from './permission-hints';

const editable = (over: Partial<typeof state>, assigneeIds: string[] = [], projectId = 'p1') => {
  Object.assign(state, { role: undefined, admin: false, editAny: false }, over);
  return renderHook(() => usePermissionHints('o')).result.current.taskEditReason({ projectId, assigneeIds, createdBy: 'autre' }) === undefined;
};

describe('taskEditReason et le rôle de projet', () => {
  it('responsable et contributeur modifient toute tâche de leur projet, et de lui seul', () => {
    expect(editable({ role: 'lead' })).toBe(true);
    expect(editable({ role: 'contributor' })).toBe(true);
    expect(editable({ role: 'contributor' }, [], 'p2')).toBe(false);
  });

  it('un lecteur ne modifie que ce qui lui est assigné, même avec « modifier toute tâche »', () => {
    expect(editable({ role: 'viewer', editAny: true })).toBe(false);
    expect(editable({ role: 'viewer' }, ['me'])).toBe(true);
  });

  it('un administrateur n’est pas limité par son rôle de projet', () => {
    expect(editable({ role: 'viewer', admin: true })).toBe(true);
  });
});
