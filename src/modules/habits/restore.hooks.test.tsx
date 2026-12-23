// @vitest-environment jsdom
// « Annuler » la suppression d'une habitude rend TOUT son historique : la liste
// n'en porte que les 400 derniers jours.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const repo = { deleteHabit: vi.fn(), createHabit: vi.fn(), fetchAllForExport: vi.fn() };
const autoRepo = { list: vi.fn(), enable: vi.fn(), claimDay: vi.fn() };
vi.mock('@/lib/repository.factory', () => ({ getHabitsRepository: () => repo }));
vi.mock('./auto-task.instance', () => ({ getHabitAutoTaskRepository: () => autoRepo }));
vi.mock('@/lib/toast', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { useDeleteHabit } from './hooks';
import { useRestoreHabit } from './restore.hooks';
import { habitKeys } from './constants';
import type { Habit } from './types';

const LISTED: Habit = {
  id: 'h1', name: 'Lire', frequency: 'daily', estimatedTime: 30, color: 'blue', icon: 'book',
  completions: { '2026-12-22': true }, completionsTotal: 3,
};
const FULL = { '2024-01-01': true, '2024-01-02': true, '2026-12-22': true };

async function deleteThenUndo(listed: Habit) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  qc.setQueryData(habitKeys.lists(), [listed]);
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => ({ remove: useDeleteHabit(), restore: useRestoreHabit() }), { wrapper });
  await act(() => result.current.remove.mutateAsync('h1'));
  await act(() => result.current.restore.mutateAsync(listed));
}

beforeEach(() => {
  vi.resetAllMocks();
  repo.createHabit.mockResolvedValue(LISTED);
  repo.fetchAllForExport.mockResolvedValue([{ ...LISTED, completions: FULL }]);
  autoRepo.list.mockResolvedValue([]);
});

describe('useRestoreHabit', () => {
  it('rend les jours cochés que la liste ne portait pas', async () => {
    await deleteThenUndo(LISTED);
    expect(repo.createHabit).toHaveBeenCalledWith(expect.objectContaining({ completions: FULL }), { restoreId: 'h1' });
  });

  it('ne relit pas l historique quand la liste le porte en entier', async () => {
    await deleteThenUndo({ ...LISTED, completionsTotal: 1 });
    expect(repo.fetchAllForExport).not.toHaveBeenCalled();
  });

  it('rend la création automatique de tâche, sans recréer celle du jour déjà faite', async () => {
    autoRepo.list.mockResolvedValue([{ habitId: 'h1', category: 'c1', lastDay: '2026-12-23' }]);
    await deleteThenUndo({ ...LISTED, completionsTotal: 1 });
    expect(autoRepo.enable).toHaveBeenCalledWith('h1', 'c1');
    expect(autoRepo.claimDay).toHaveBeenCalledWith('h1', '2026-12-23');
  });
});
