// @vitest-environment jsdom
// Le nombre de « À décider » (pastille, titre de l'Aperçu) ne s'affiche qu'une
// fois toutes ses sources lues : un total partiel montrait 6 puis 7.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';

const NOW = '2026-12-20T10:00:00Z';
const review = { id: 't1', orgId: 'o1', projectId: 'p1', name: 'A', priority: 3, assigneeIds: ['x'], createdBy: 'x', validatorId: 'me', completed: false, status: 'review', createdAt: NOW, updatedAt: NOW };
const mention = { id: 'n1', taskId: 't2', kind: 'mention', type: 'mention', createdAt: NOW, readAt: null };
const LOADING = { data: undefined, isLoading: true };
const src = vi.hoisted(() => ({ members: {} as object, slice: (_f: { ids?: string[] }): object => ({}), notifications: {} as object, joins: {} as object, absences: {} as object }));
const loaded = () => {
  src.members = { data: [{ userId: 'me', role: 'admin' }], isLoading: false };
  src.slice = (f) => ({ data: f.ids ? [] : [review], isLoading: false });
  src.notifications = { data: [], isLoading: false };
  src.joins = { data: [{ id: 'j1', requestedAt: NOW }], isLoading: false };
  src.absences = { data: [], isLoading: false };
};
vi.mock('@/modules/team-projects', () => ({
  useCanDecideAsValidator: () => false,
  useTeamProjectMembers: () => ({ data: [], isLoading: false }),
  useTeamTaskSlice: (_o: string, f: { ids?: string[] }, o?: { enabled?: boolean }) => (o?.enabled === false ? { data: undefined, isLoading: false } : src.slice(f)),
}));
vi.mock('@/modules/organizations', () => ({
  useMyOrgPermissions: () => ({ can: {} }),
  useOrgJoinRequests: () => src.joins,
  useOrgMembers: () => src.members,
  useOrgNotifications: () => src.notifications,
}));
vi.mock('@/modules/org-absences', () => ({ useAbsenceCoverRequests: () => [], useOrgAbsences: () => src.absences }));
vi.mock('./my-work.helpers', async (original) => ({ ...(await original<object>()), unreadMentions: (n: object[]) => n }));

const { useApercuDecisions } = await import('./apercu-decisions.hooks');
const read = () => renderHook(() => useApercuDecisions('o1', 'me'));
afterEach(cleanup);

describe('useApercuDecisions : jamais un total partiel', () => {
  it('tout est lu : le total', () => {
    loaded();
    expect(read().result.current).toMatchObject({ count: 2, isLoading: false });
  });

  it.each(['members', 'notifications', 'joins', 'absences'] as const)('%s en cours de lecture : aucun nombre', (source) => {
    loaded();
    src[source] = LOADING;
    expect(read().result.current).toMatchObject({ count: 0, isLoading: true });
  });

  it('une mention dont la tâche se lit encore : aucun nombre', () => {
    loaded();
    src.notifications = { data: [mention], isLoading: false };
    src.slice = (f) => (f.ids ? LOADING : { data: [review], isLoading: false });
    expect(read().result.current).toMatchObject({ count: 0, isLoading: true });
  });

  it.each(['members', 'notifications', 'joins', 'absences'] as const)('%s illisible : dit l’échec, pas « rien à décider »', (source) => {
    loaded();
    src[source] = { data: undefined, isLoading: false, isError: true, refetch: vi.fn() };
    expect(read().result.current.isError).toBe(true);
  });

  it('une relecture qui échoue garde ce qui était lu, sans annoncer d’échec', () => {
    loaded();
    src.joins = { data: [{ id: 'j1', requestedAt: NOW }], isLoading: false, isError: true };
    expect(read().result.current).toMatchObject({ count: 2, isError: false });
  });

  it('une source relue après coup ne vide pas la pastille', () => {
    loaded();
    const { result, rerender } = read();
    src.notifications = { data: [mention], isLoading: false };
    src.slice = (f) => (f.ids ? LOADING : { data: [review], isLoading: false });
    rerender();
    expect(result.current).toMatchObject({ count: 2, isLoading: false });
  });
});
