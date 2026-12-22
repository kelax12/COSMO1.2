// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CoverItem, OrgAbsence, ReplacementContext } from '@/modules/org-absences';
import type { OrgMember } from '@/modules/organizations';
import { makeApiError } from '@/lib/normalizeApiError';
import { loadCatalogs } from '@/i18n/catalog';
import AbsenceCoverDialog from './AbsenceCoverDialog';
import type { CoverData } from './use-cover-context';

const holder = vi.hoisted(() => ({ cover: {} as unknown, save: vi.fn(), toastError: vi.fn() }));
vi.mock('@/lib/toast', () => ({ toast: { error: holder.toastError, success: vi.fn() } }));
vi.mock('./use-cover-context', () => ({ useCoverData: () => holder.cover }));
vi.mock('./AwayNote', () => ({ default: () => null }));
vi.mock('@/modules/org-absences/repository.instance', () => ({
  getOrgAbsencesRepository: () => ({ saveAbsence: holder.save, getAbsences: async () => [] }),
}));

const member = (userId: string, displayName: string) =>
  ({ orgId: 'o', userId, displayName, role: 'member', managerId: null, joinedAt: '' }) as OrgMember;
const members = [member('p', 'Paul'), member('dev', 'Dina'), member('mkt', 'Marc')];
const item: CoverItem = {
  key: 'project:x', kind: 'project', id: 'x', name: 'Projet Dev', projectId: 'x', day: '2027-01-06', overdue: false, others: [],
};
const context = {
  absentId: 'p', startDay: '2027-01-04', members,
  teamMembers: ['p', 'dev'].map((userId) => ({ teamId: 'eq', userId, orgId: 'o' })),
  projects: [{ id: 'x', teamId: 'eq', ownerId: 'p' }],
  projectMembers: [], projectTeams: [], openTasks: [], openCounts: new Map(), absences: [], canAssign: () => true,
} as unknown as ReplacementContext;
const saved: OrgAbsence = {
  id: 'a', orgId: 'o', userId: 'p', startDay: '2027-01-04', endDay: '2027-01-08', coverRequestedAt: '2026-12-22T10:00:00Z',
};

function show() {
  const items = [item];
  holder.cover = {
    isLoading: false, failed: false, retry: () => {}, isAdmin: true, members, workDays: [1, 2, 3, 4, 5],
    itemsFor: () => items, contextFor: () => context, canReassign: () => true,
  } satisfies CoverData;
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AbsenceCoverDialog orgId="o" userId="p" period={saved} saved={saved} onClose={onClose} />
    </QueryClientProvider>,
  );
  return onClose;
}
const validate = () => fireEvent.click(screen.getByRole('button', { name: 'Valider' }));

beforeAll(async () => {
  window.matchMedia ??= ((media: string) => ({
    matches: false, media, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  await loadCatalogs('fr');
});
beforeEach(() => { holder.save.mockReset(); holder.toastError.mockReset(); });
afterEach(cleanup);

describe('AbsenceCoverDialog', () => {
  it('« Une autre personne » ne liste pas qui ne voit pas le projet', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: /Projet Dev/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Une autre personne' }));
    expect(screen.getAllByText('Dina').length).toBeGreaterThan(0);
    expect(screen.queryByText('Marc')).toBeNull();
  });

  it('envoie l’absence telle que lue à l’ouverture', async () => {
    holder.save.mockResolvedValue('a');
    const onClose = show();
    validate();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(holder.save).toHaveBeenCalledWith('o', expect.objectContaining({
      saved, changes: [{ kind: 'project', id: 'x', action: 'reassign', to: 'dev' }],
    }));
  });

  it.each([
    ['absence_changed', 'se ferme : ses dates ne sont plus les bonnes', 1],
    ['absence_stale_item', 'reste ouverte : la liste est relue', 0],
  ])('%s : le dit, et %s', async (code, _what, closed) => {
    const refusal = makeApiError(code);
    holder.save.mockImplementation(async () => { throw refusal; });
    const onClose = show();
    validate();
    await waitFor(() => expect(holder.toastError).toHaveBeenCalledWith(`Absence non enregistrée : ${refusal.message}`));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Valider' }) as HTMLButtonElement).disabled).toBe(false));
    expect(onClose).toHaveBeenCalledTimes(closed);
  });
});
