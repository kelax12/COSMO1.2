// @vitest-environment jsdom
// « Annuler » un créneau : la suppression en vol d'abord, puis la tâche qu'il
// désigne (clé étrangère), et seulement ensuite le créneau.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const events = { create: vi.fn(), delete: vi.fn(), getLinkedToTasks: vi.fn(async () => []), update: vi.fn() };
const tasks = { create: vi.fn() };
vi.mock('@/lib/repository.factory', () => ({ getEventsRepository: () => events, getTasksRepository: () => tasks }));
vi.mock('@/lib/toast', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { useDeleteEvent, useRestoreEvent } from './hooks';
import { useRestoreTask } from '@/modules/tasks/restore.hooks';
import type { CalendarEvent } from './types';
import type { Task } from '@/modules/tasks/types';

const EVENT = { id: 'e1', title: 'Créneau', start: '2026-12-23T09:00:00Z', end: '2026-12-23T10:00:00Z', color: '#111111', taskId: 't1' } as CalendarEvent;
const TASK = { id: 't1', name: 'Dossier' } as Task;
const pause = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

function mount() {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return renderHook(() => ({ remove: useDeleteEvent(), restore: useRestoreEvent(), restoreTask: useRestoreTask() }), { wrapper });
}

beforeEach(() => {
  vi.resetAllMocks();
  events.create.mockResolvedValue(EVENT);
});

describe('useRestoreEvent', () => {
  it('attend la tâche restaurée en même temps', async () => {
    let done!: () => void;
    tasks.create.mockReturnValue(new Promise((r) => { done = () => r(TASK); }));
    const { result } = mount();
    act(() => { result.current.restoreTask.mutate(TASK); result.current.restore.mutate(EVENT); });
    await pause();
    expect(tasks.create).toHaveBeenCalledTimes(1);
    expect(events.create).not.toHaveBeenCalled();
    done();
    await waitFor(() => expect(events.create).toHaveBeenCalledTimes(1));
  });

  it('suppression refusée : rien à recréer, la ligne est toujours là', async () => {
    let fail!: () => void;
    events.delete.mockReturnValue(new Promise((_r, reject) => { fail = () => reject(new Error('x')); }));
    const { result } = mount();
    act(() => { result.current.remove.mutate('e1'); });
    await pause();
    act(() => { result.current.restore.mutate(EVENT); });
    await pause();
    fail();
    await waitFor(() => expect(result.current.restore.isSuccess).toBe(true));
    expect(events.create).not.toHaveBeenCalled();
  });
});
