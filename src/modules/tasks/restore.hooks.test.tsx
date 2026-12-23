// @vitest-environment jsdom
// « Annuler » une suppression rend la tâche ENTIÈRE. Les listes viennent d'une
// lecture allégée (sans description) : l'instantané de l'écran ne suffit pas.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const tasksRepo = {
  getById: vi.fn(), delete: vi.fn(), create: vi.fn(),
  getDependencies: vi.fn(), addDependency: vi.fn(),
};
const eventsRepo = { getLinkedToTasks: vi.fn(), update: vi.fn() };

vi.mock('@/lib/repository.factory', () => ({
  getTasksRepository: () => tasksRepo,
  getEventsRepository: () => eventsRepo,
}));
vi.mock('@/lib/toast', () => ({ toast: { error: vi.fn(), success: vi.fn(), custom: vi.fn() } }));

import { useDeleteTask } from './hooks';
import { useRestoreTask } from './restore.hooks';
import type { Task } from './types';

const LISTED: Task = {
  id: 't1', name: 'Dossier', priority: 1, category: '', deadline: '', estimatedTime: 0,
  bookmarked: false, completed: false,
};

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return renderHook(() => ({ remove: useDeleteTask(), restore: useRestoreTask() }), { wrapper });
}

beforeEach(() => {
  vi.resetAllMocks();
  tasksRepo.getById.mockResolvedValue({ ...LISTED, description: 'Trois pages de notes' });
  tasksRepo.getDependencies.mockResolvedValue([{ taskId: 't1', dependsOnId: 't2' }, { taskId: 't8', dependsOnId: 't9' }]);
  tasksRepo.delete.mockResolvedValue(undefined);
  tasksRepo.create.mockImplementation(async (input: Partial<Task>, o?: { restoreId?: string }) => ({ ...input, id: o?.restoreId }));
  eventsRepo.getLinkedToTasks.mockResolvedValue([{ id: 'e1', taskId: 't1' }, { id: 'e2', taskId: 't2' }]);
});

describe('useRestoreTask', () => {
  it('rend la description absente de la liste', async () => {
    const { result } = mount();
    await act(() => result.current.remove.mutateAsync('t1'));
    await act(() => result.current.restore.mutateAsync(LISTED));
    expect(tasksRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Dossier', description: 'Trois pages de notes' }), { restoreId: 't1' },
    );
  });

  it('rend les dépendances et les créneaux liés, que la base a détachés', async () => {
    const { result } = mount();
    await act(() => result.current.remove.mutateAsync('t1'));
    await act(() => result.current.restore.mutateAsync(LISTED));
    expect(tasksRepo.addDependency.mock.calls).toEqual([['t1', 't2']]);
    expect(eventsRepo.update.mock.calls).toEqual([['e1', { taskId: 't1' }]]);
  });

  it('relecture impossible : la suppression et l annulation passent quand même', async () => {
    tasksRepo.getById.mockRejectedValue(new Error('x'));
    const { result } = mount();
    await act(() => result.current.remove.mutateAsync('t1'));
    await act(() => result.current.restore.mutateAsync(LISTED));
    expect(tasksRepo.create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Dossier' }), { restoreId: 't1' });
  });

  it('« Annuler » cliqué avant la fin de la suppression attend qu elle soit faite', async () => {
    let finish!: () => void;
    tasksRepo.delete.mockReturnValue(new Promise<void>((r) => { finish = r; }));
    const { result } = mount();
    act(() => result.current.remove.mutate('t1'));
    await waitFor(() => expect(tasksRepo.delete).toHaveBeenCalled());
    act(() => result.current.restore.mutate(LISTED));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(tasksRepo.create).not.toHaveBeenCalled();
    finish();
    await waitFor(() => expect(tasksRepo.create).toHaveBeenCalledTimes(1));
  });
});
