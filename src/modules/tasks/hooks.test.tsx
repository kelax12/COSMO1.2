// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Fake repository — only the methods exercised here.
const fakeRepo = {
  listAll: vi.fn(),
  create: vi.fn(),
  delete: vi.fn(),
  getById: vi.fn(async () => null),
  getDependencies: vi.fn(async () => []),
};

vi.mock('@/lib/repository.factory', () => ({
  getTasksRepository: () => fakeRepo,
  getEventsRepository: () => ({ getLinkedToTasks: async () => [] }),
}));
// `appModeStore` est requis en plus de `useIsDemo` : les hooks de création
// comptent l'engagement démo (src/lib/demo-engagement.ts), qui lit le store
// directement. Un mock partiel casserait l'import du module testé.
vi.mock('@/lib/app-mode.store', () => ({
  useIsDemo: () => true,
  appModeStore: { isDemo: true, setDemo: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

import { useTasks, useCreateTask, useDeleteTask } from './hooks';
import { taskKeys } from './constants';
import type { Task } from './types';

const sampleTask: Task = {
  id: '1', name: 'A', priority: 3, category: 'c', deadline: '', estimatedTime: 0,
  bookmarked: false, completed: false,
};

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

beforeEach(() => {
  fakeRepo.listAll.mockReset();
  fakeRepo.create.mockReset();
  fakeRepo.delete.mockReset();
});

describe('useTasks', () => {
  it('fetches tasks from the repository', async () => {
    // V14.1 : le jeu de travail = non terminées + terminées récemment, deux
    // lectures sans plafond, jamais getAll().
    fakeRepo.listAll.mockImplementation(async (q: { status?: string }) => (q.status === "active" ? [sampleTask] : []));
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useTasks(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([sampleTask]);
    expect(fakeRepo.listAll).toHaveBeenCalledTimes(2);
    expect(fakeRepo.listAll.mock.calls.map((c) => Object.keys(c[0]).sort())).toEqual([["status"], ["completedSince"]]);
  });

  it('does not fetch when disabled', () => {
    fakeRepo.listAll.mockResolvedValue([]);
    const { wrapper } = makeWrapper();
    renderHook(() => useTasks({ enabled: false }), { wrapper });
    expect(fakeRepo.listAll).not.toHaveBeenCalled();
  });
});

describe('useCreateTask', () => {
  it('validates, calls repo.create, and injects the result at the top of the cache', async () => {
    const created: Task = { ...sampleTask, id: '99', name: 'New' };
    fakeRepo.create.mockResolvedValue(created);
    const { qc, wrapper } = makeWrapper();
    qc.setQueryData(taskKeys.lists(), [sampleTask]);

    const { result } = renderHook(() => useCreateTask(), { wrapper });
    await result.current.mutateAsync({
      name: 'New', priority: 3, category: 'c', deadline: '', estimatedTime: 0, bookmarked: false, completed: false,
    });

    expect(fakeRepo.create).toHaveBeenCalledTimes(1);
    const cached = qc.getQueryData<Task[]>(taskKeys.lists());
    expect(cached?.[0]).toEqual(created); // new task prepended
    expect(cached).toHaveLength(2);
  });

  it('rejects invalid input before hitting the repository (zod guard)', async () => {
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useCreateTask(), { wrapper });
    await expect(
      result.current.mutateAsync({
        name: '', priority: 3, category: 'c', deadline: '', estimatedTime: 0, bookmarked: false, completed: false,
      }),
    ).rejects.toBeTruthy();
    expect(fakeRepo.create).not.toHaveBeenCalled();
  });
});

describe('useDeleteTask', () => {
  it('calls repo.delete with the id', async () => {
    fakeRepo.delete.mockResolvedValue(undefined);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useDeleteTask(), { wrapper });
    await result.current.mutateAsync('1');
    expect(fakeRepo.delete).toHaveBeenCalledWith('1');
  });
});
