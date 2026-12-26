// @vitest-environment jsdom
// Le jour est réservé avant la création : une création ratée doit être reprise.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const h = vi.hoisted(() => ({
  lastDay: null as string | null,
  tasks: new Map<string, unknown>(),
  create: vi.fn(),
  setting: true,
}));
vi.mock('@/modules/habits/auto-task.instance', () => ({
  getHabitAutoTaskRepository: () => ({
    list: async () => (h.setting ? [{ habitId: 'h1', category: null, lastDay: h.lastDay }] : []),
    claimDay: async (_id: string, day: string) => {
      if (h.lastDay !== null && h.lastDay >= day) return false;
      h.lastDay = day;
      return true;
    },
  }),
}));
vi.mock('@/modules/habits', async (o) => ({
  ...(await o<typeof import('@/modules/habits')>()),
  useHabits: () => ({ data: HABITS }),
}));
vi.mock('@/lib/repository.factory', async (o) => ({
  ...(await o<typeof import('@/lib/repository.factory')>()),
  getTasksRepository: () => ({ create: h.create, getById: async (id: string) => h.tasks.get(id) ?? null }),
}));
vi.mock('@/lib/toast', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const HABITS = [{ id: 'h1', name: 'Lire', estimatedTime: 20, frequency: 'daily', completions: {} }];

import HabitAutoTaskRunner from './HabitAutoTaskRunner';

const mount = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <HabitAutoTaskRunner />
  </QueryClientProvider>,
);
const store = (input: object, o?: { restoreId?: string }) => {
  const id = o?.restoreId ?? 'sans-id';
  const task = { ...input, id };
  h.tasks.set(id, task);
  return task;
};
const settle = () => new Promise((r) => setTimeout(r, 60));
const later = (ms: number) => vi.spyOn(Date, 'now').mockReturnValue(new Date().getTime() + ms);

beforeEach(() => {
  localStorage.clear();
  h.lastDay = null; h.setting = true; h.tasks.clear();
  h.create.mockReset().mockImplementation(async (i: object, o?: { restoreId?: string }) => store(i, o));
});
afterEach(() => { vi.restoreAllMocks(); });

describe('HabitAutoTaskRunner', () => {
  it('crée une seule tâche par jour', async () => {
    mount().unmount();
    const view = mount();
    await waitFor(() => expect(h.tasks.size).toBe(1));
    view.unmount();
    later(120_000);
    mount();
    await settle();
    expect(h.create).toHaveBeenCalledTimes(1);
  });

  it('création ratée : reprise au passage suivant, une fois le délai passé', async () => {
    h.create.mockRejectedValueOnce(new Error('réseau'));
    const view = mount();
    await waitFor(() => expect(h.create).toHaveBeenCalledTimes(1));
    await settle();
    expect(h.create).toHaveBeenCalledTimes(1); // pas de boucle sur l'échec
    view.unmount();
    later(120_000);
    mount();
    await waitFor(() => expect(h.tasks.size).toBe(1));
  });

  it('réponse perdue mais tâche écrite : la reprise ne la double pas', async () => {
    h.create.mockImplementationOnce(async (i: object, o?: { restoreId?: string }) => { store(i, o); throw new Error('réponse perdue'); });
    const view = mount();
    await waitFor(() => expect(h.tasks.size).toBe(1));
    await settle();
    view.unmount();
    later(120_000);
    mount();
    await settle();
    expect(h.create).toHaveBeenCalledTimes(1);
  });

  it('option coupée entre-temps : aucune reprise', async () => {
    h.create.mockRejectedValueOnce(new Error('réseau'));
    const view = mount();
    await waitFor(() => expect(h.create).toHaveBeenCalledTimes(1));
    await settle();
    view.unmount();
    h.setting = false;
    later(120_000);
    mount();
    await settle();
    expect(h.tasks.size).toBe(0);
  });
});
