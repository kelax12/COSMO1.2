// @vitest-environment jsdom
// Formulaires d'équipe : ce qui s'écrit vraiment quand un ajout échoue en route,
// ou quand une autre personne a modifié la même équipe pendant la saisie.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const repo = {
  createTeam: vi.fn(),
  updateTeam: vi.fn(),
  addTeamMember: vi.fn(),
  removeTeamMember: vi.fn(),
  setTeamLead: vi.fn(),
};
vi.mock('@/lib/repository.factory', () => ({ getOrgTeamsRepository: () => repo }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

import { useCreateTeamWithMembers, useEditTeamWithMembers } from './hooks';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

beforeEach(() => {
  Object.values(repo).forEach((fn) => fn.mockReset().mockResolvedValue(undefined));
  repo.createTeam.mockResolvedValue({ id: 't1' });
});

describe('useCreateTeamWithMembers', () => {
  it("un ajout refusé n'annule pas la création : le formulaire se ferme, sans seconde équipe", async () => {
    repo.addTeamMember.mockImplementation((_t: string, _o: string, userId: string) =>
      userId === 'parti' ? Promise.reject(new Error('refus')) : Promise.resolve());
    const { result } = renderHook(() => useCreateTeamWithMembers('o1'), { wrapper });
    await act(async () => {
      await expect(result.current({ name: 'A', color: 'c', memberIds: ['parti', 'zoe'], leadId: 'zoe' }))
        .resolves.toEqual({ id: 't1' });
    });
    expect(repo.addTeamMember).toHaveBeenCalledWith('t1', 'o1', 'zoe');
    expect(repo.setTeamLead).toHaveBeenCalledWith('t1', 'zoe', true);
  });

  it('une création refusée reste un échec, sans ajout de membre', async () => {
    repo.createTeam.mockRejectedValue(new Error('refus'));
    const { result } = renderHook(() => useCreateTeamWithMembers('o1'), { wrapper });
    await act(async () => {
      await expect(result.current({ name: 'A', color: 'c', memberIds: ['zoe'], leadId: null })).rejects.toThrow();
    });
    expect(repo.addTeamMember).not.toHaveBeenCalled();
  });
});

describe('useEditTeamWithMembers', () => {
  const opened = { name: 'A', color: 'c', description: null, memberIds: ['ann', 'bob'], leadId: 'ann' };

  it("n'écrit que les champs changés, et rien sur un membre ajouté entre-temps", async () => {
    const { result } = renderHook(() => useEditTeamWithMembers('o1'), { wrapper });
    await act(() => result.current('t1', opened, { ...opened, name: 'B' }, ['ann', 'bob', 'nouveau']));
    expect(repo.updateTeam).toHaveBeenCalledWith('t1', { name: 'B' });
    expect(repo.removeTeamMember).not.toHaveBeenCalled();
    expect(repo.addTeamMember).not.toHaveBeenCalled();
  });

  it('un nouvel essai après un échec partiel ne rejoue pas ce qui est déjà fait', async () => {
    const { result } = renderHook(() => useEditTeamWithMembers('o1'), { wrapper });
    await act(() => result.current('t1', opened, { ...opened, memberIds: ['ann', 'zoe', 'kim'] }, ['ann', 'zoe']));
    expect(repo.addTeamMember.mock.calls.map((c) => c[2])).toEqual(['kim']);
    expect(repo.removeTeamMember).not.toHaveBeenCalled();
  });
});
