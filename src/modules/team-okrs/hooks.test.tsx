// @vitest-environment jsdom
// La carte envoie la valeur qu'elle AFFICHAIT (`seenValue`) : deux saisies
// rapprochées d'une même personne ne doivent pas se prendre pour un conflit,
// et un vrai conflit doit laisser voir la valeur du collègue.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LocalStorageTeamOKRsRepository } from './local.repository';

const repo = new LocalStorageTeamOKRsRepository();
vi.mock('@/lib/repository.factory', () => ({ getTeamOKRsRepository: () => repo }));
const { error } = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('@/lib/toast', () => ({ toast: { error, success: vi.fn() } }));

import { useEditTeamOKR, useTeamOKRs, useUpdateTeamKR } from './hooks';

const ORG = 'org-demo-1';

const setup = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => ({ list: useTeamOKRs(ORG), update: useUpdateTeamKR(ORG), edit: useEditTeamOKR(ORG) }), { wrapper });
  await waitFor(() => expect(result.current.list.data?.length).toBeGreaterThan(0));
  const shown = () => result.current.list.data![0].keyResults[0];
  const type = (value: number) =>
    act(() => { result.current.update.mutate({ krId: shown().id, input: { currentValue: value }, seenValue: shown().currentValue }); });
  return { result, shown, type };
};

beforeEach(() => {
  localStorage.clear();
  error.mockReset();
});

describe('useUpdateTeamKR', () => {
  it('deux saisies avant la fin de la première : les deux passent, la dernière reste', async () => {
    const { result, shown, type } = await setup();
    const start = shown().currentValue;
    type(start + 1);
    await waitFor(() => expect(shown().currentValue).toBe(start + 1));
    type(start + 2);
    await waitFor(() => expect(result.current.update.isSuccess).toBe(true));
    expect(error).not.toHaveBeenCalled();
    expect((await repo.getAll(ORG))[0].keyResults[0].currentValue).toBe(start + 2);
  });

  it('un collègue a avancé entre-temps : refus dit, et sa valeur s’affiche', async () => {
    const { shown, type } = await setup();
    const start = shown().currentValue;
    await repo.updateKeyResult(shown().id, { currentValue: start + 5 });
    type(start + 1);
    await waitFor(() => expect(error).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(shown().currentValue).toBe(start + 5));
  });
});

describe('useEditTeamOKR', () => {
  it('envoie l’objectif, ses KR et les valeurs lues dans la même écriture', async () => {
    const { result } = await setup();
    const spy = vi.spyOn(repo, 'update');
    const [okr] = result.current.list.data!;
    const keyResults = okr.keyResults.map(({ id, title, targetValue, currentValue }) => ({ id, title, targetValue, currentValue }));
    const openedKrValues = Object.fromEntries(okr.keyResults.map((k) => [k.id, k.currentValue]));
    await act(() => result.current.edit.mutateAsync({ okrId: okr.id, meta: { title: 'Relu' }, keyResults, openedKrValues }));
    expect(spy.mock.calls).toEqual([[okr.id, { title: 'Relu', keyResults, openedKrValues }]]);
  });
});
