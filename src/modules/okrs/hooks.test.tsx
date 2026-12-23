// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const fakeRepo = {
  getAll: vi.fn(),
  getFiltered: vi.fn(),
  create: vi.fn(),
  delete: vi.fn(),
  updateKeyResult: vi.fn(),
};

vi.mock('@/lib/repository.factory', () => ({ getOKRsRepository: () => fakeRepo }));
// `appModeStore` est requis en plus de `useIsDemo` : les hooks de création
// comptent l'engagement démo (src/lib/demo-engagement.ts), qui lit le store
// directement. Un mock partiel casserait l'import du module testé.
vi.mock('@/lib/app-mode.store', () => ({
  useIsDemo: () => true,
  appModeStore: { isDemo: true, setDemo: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

import {
  useOkrs, useCreateOkr, useDeleteOkr, useUpdateKeyResult,
} from './hooks';
import { okrsKeys } from './constants';
import type { OKR } from './types';

const okr: OKR = {
  id: 'o1', title: 'Culture', description: '', category: 'perso',
  progress: 50, completed: false, keyResults: [],
  startDate: '2026-01-01', endDate: '2026-12-31',
};

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

beforeEach(() => {
  fakeRepo.getAll.mockReset();
  fakeRepo.create.mockReset();
  fakeRepo.delete.mockReset();
  fakeRepo.updateKeyResult.mockReset();
});

describe('useOkrs', () => {
  it('fetches OKRs from the repository', async () => {
    fakeRepo.getAll.mockResolvedValue([okr]);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useOkrs(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([okr]);
  });
});

describe('useCreateOkr — garde zod UX', () => {
  it('rejects an obviously invalid input (empty title) BEFORE any network call', async () => {
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useCreateOkr(), { wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({
          title: '', description: '', category: 'c',
          startDate: '2026-01-01', endDate: '2026-12-31', keyResults: [],
        } as never),
      ).rejects.toBeTruthy();
    });
    expect(fakeRepo.create).not.toHaveBeenCalled();
  });

  it('passes a valid input through to the repository', async () => {
    fakeRepo.create.mockResolvedValue(okr);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useCreateOkr(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        title: 'Culture', description: '', category: 'perso', progress: 0,
        completed: false, startDate: '2026-01-01', endDate: '2026-12-31', keyResults: [],
      } as never);
    });
    expect(fakeRepo.create).toHaveBeenCalledTimes(1);
  });
});

describe('useUpdateKeyResult', () => {
  it('forwards okrId / keyResultId / updates to the repository', async () => {
    fakeRepo.updateKeyResult.mockResolvedValue(okr);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useUpdateKeyResult(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        okrId: 'o1', keyResultId: 'kr1', updates: { currentValue: 7 },
      });
    });
    expect(fakeRepo.updateKeyResult).toHaveBeenCalledWith('o1', 'kr1', { currentValue: 7 });
  });
});

describe('useUpdateKeyResult · valeurs hors bornes', () => {
  const kr = (id: string, currentValue: number, targetValue: number, weight = 1) => ({
    id, title: id, unit: '', currentValue, targetValue, weight,
    estimatedTime: 0, completed: false, completedAt: null,
  });

  it.each([-5, Number.NaN, Number.POSITIVE_INFINITY])(
    'écrit 0 pour un avancement saisi à %s',
    async (saisie) => {
      fakeRepo.updateKeyResult.mockResolvedValue(okr);
      const { wrapper } = makeWrapper();
      const { result } = renderHook(() => useUpdateKeyResult(), { wrapper });
      await act(async () => {
        await result.current.mutateAsync({ okrId: 'o1', keyResultId: 'kr1', updates: { currentValue: saisie } });
      });
      expect(fakeRepo.updateKeyResult).toHaveBeenCalledWith('o1', 'kr1', { currentValue: 0 });
    },
  );

  it('mise à jour optimiste : pondérée, et sans diviser par une cible nulle', async () => {
    fakeRepo.updateKeyResult.mockReturnValue(new Promise(() => {}));
    const { qc, wrapper } = makeWrapper();
    qc.setQueryData(okrsKeys.lists(), [
      { ...okr, keyResults: [kr('a', 0, 10, 3), kr('b', 0, 10, 1), kr('c', 0, 0, 1)] },
    ]);
    const { result } = renderHook(() => useUpdateKeyResult(), { wrapper });
    act(() => {
      result.current.mutate({ okrId: 'o1', keyResultId: 'a', updates: { currentValue: 10 } });
    });
    await waitFor(() =>
      expect(qc.getQueryData<OKR[]>(okrsKeys.lists())?.[0].progress).toBe(60),
    );
  });
});

describe('useDeleteOkr', () => {
  it('calls repo.delete with the id', async () => {
    fakeRepo.delete.mockResolvedValue(undefined);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useDeleteOkr(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync('o1');
    });
    expect(fakeRepo.delete).toHaveBeenCalledWith('o1');
  });
});

describe('useUpdateKeyResult, frappes rapprochées', () => {
  it('les écritures partent une par une : la dernière valeur saisie gagne', async () => {
    const releases: Array<() => void> = [];
    fakeRepo.getAll.mockResolvedValue([okr]);
    fakeRepo.updateKeyResult.mockImplementation(() => new Promise((r) => { releases.push(() => r(okr)); }));
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useUpdateKeyResult(), { wrapper });
    const type = (currentValue: number) => result.current.mutate({ okrId: 'o1', keyResultId: 'k1', updates: { currentValue } });
    act(() => { type(1); type(12); });
    await waitFor(() => expect(fakeRepo.updateKeyResult).toHaveBeenCalled());
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(fakeRepo.updateKeyResult).toHaveBeenCalledTimes(1);
    await act(async () => { releases[0](); });
    await waitFor(() => expect(fakeRepo.updateKeyResult).toHaveBeenCalledTimes(2));
    expect(fakeRepo.updateKeyResult.mock.calls[1][2]).toEqual({ currentValue: 12 });
    await act(async () => { releases[1](); });
  });
});
