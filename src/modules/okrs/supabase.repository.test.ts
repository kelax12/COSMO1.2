import { describe, it, expect, beforeEach, vi } from 'vitest';
import { supabaseMock } from '@/test/supabase-mock';

vi.mock('@/lib/supabase', async () => {
  const { supabaseMock: mock } = await import('@/test/supabase-mock');
  return { supabase: mock.client };
});
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

import { SupabaseOKRsRepository } from './supabase.repository';
import type { KeyResult } from './types';

const repo = new SupabaseOKRsRepository();

const KR_UUID = '33333333-3333-4333-8333-333333333333';
const VALID_ISO = '2026-01-01T00:00:00.000Z';

const krRow = {
  id: KR_UUID, okr_id: 'okr1', user_id: 'u1', title: 'Lire 10 livres',
  unit: 'livres', current_value: 5, target_value: 10,
  estimated_time: 60, completed: false, completed_at: null,
};

const okrRow = {
  id: 'okr1', title: 'Culture', description: '', category: 'perso',
  progress: 50, completed: false, key_results: [],
  start_date: '2026-01-01', end_date: '2026-12-31',
};

const jsonbKR: KeyResult = {
  id: KR_UUID, title: 'KR JSONB', unit: 'x', currentValue: 1, targetValue: 2,
  estimatedTime: 0, completed: false, completedAt: null,
};

beforeEach(() => supabaseMock.reset());

describe('SupabaseOKRsRepository — lecture', () => {
  it('getAll: batches KRs via .in(okr_id) and falls back to JSONB when the table is empty', async () => {
    supabaseMock.queueTable('okrs', { data: [{ ...okrRow, key_results: [jsonbKR] }] });
    supabaseMock.queueTable('key_results', { data: [] }); // table vide → fallback

    const result = await repo.getAll();

    expect(supabaseMock.argsOf('key_results', 'in')).toEqual(['okr_id', ['okr1']]);
    expect(result[0].keyResults).toEqual([jsonbKR]); // JSONB préservé
  });

  it('getAll: prefers the dedicated table over JSONB and coerces numerics', async () => {
    supabaseMock.queueTable('okrs', { data: [{ ...okrRow, key_results: [jsonbKR] }] });
    supabaseMock.queueTable('key_results', { data: [{ ...krRow, current_value: '5' }] });

    const result = await repo.getAll();
    expect(result[0].keyResults[0].currentValue).toBe(5); // Number(), pas '5'
    expect(result[0].keyResults[0].title).toBe('Lire 10 livres');
  });

  it('getPage: FORGED cursor rejected before any .or() (N6 injection guard)', async () => {
    supabaseMock.queueTable('okrs', { data: [] });
    await expect(
      repo.getPage({ cursor: 'aaa","bbb")', cursorDate: VALID_ISO }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    expect(supabaseMock.argsOf('okrs', 'or')).toBeUndefined();
  });
});

// Les règles d'écriture (journal, B17, B18, verrou) vivent dans la migration 296
// et sa preuve ; ici, ce que le client envoie et ce qu'il fait d'un refus.
describe('SupabaseOKRsRepository, écriture en une transaction (mig. 296)', () => {
  const input = {
    title: 'Culture', description: '', category: 'perso', progress: 0, completed: false,
    keyResults: [jsonbKR], startDate: '2026-01-01', endDate: '2026-12-31',
  };
  const completion = (i: number) => ({
    id: `c${i}`, krId: KR_UUID, okrId: 'okr1', userId: 'someone-else',
    completedAt: '2026-03-01T08:00:00.000Z', krTitle: 'Lire', okrTitle: 'Culture',
  });
  const args = () => supabaseMock.rpcCalls[0].args as Record<string, unknown>;

  it('create : un seul appel, aucune table touchée, la ligne rendue est relue', async () => {
    supabaseMock.queueRpc('create_okr', { data: { ...okrRow, key_results: [jsonbKR] } });
    const created = await repo.create(input);
    expect(supabaseMock.rpcCalls.map((c) => c.fn)).toEqual(['create_okr']);
    expect(supabaseMock.queries).toHaveLength(0);
    expect(args()).toMatchObject({ p_key_results: [jsonbKR], p_id: null, p_completions: null });
    expect(args().p_okr).toMatchObject({ title: 'Culture', start_date: '2026-01-01', end_date: '2026-12-31' });
    expect(args().p_okr).not.toHaveProperty('key_results');
    expect(created).toMatchObject({ id: 'okr1', progress: 50, keyResults: [jsonbKR] });
  });

  it('« Annuler » : identifiant et journal dans le même appel, dates d’origine, borné à 100 (B18)', async () => {
    supabaseMock.queueRpc('create_okr', { data: okrRow });
    await repo.create(input, { restoreId: 'okr1', completions: Array.from({ length: 250 }, (_, i) => completion(i)) });
    expect(supabaseMock.rpcCalls).toHaveLength(1);
    expect(args().p_id).toBe('okr1');
    const rows = args().p_completions as object[];
    expect(rows).toHaveLength(100);
    // Ni l'identifiant de la ligne, ni son auteur : le serveur les pose.
    expect(rows[0]).toEqual({ kr_id: KR_UUID, completed_at: '2026-03-01T08:00:00.000Z', kr_title: 'Lire', okr_title: 'Culture' });
  });

  it('update : champs whitelistés, résultats clés et valeurs lues à l’ouverture', async () => {
    supabaseMock.queueRpc('update_okr', { data: okrRow });
    await repo.update('okr1', { title: 'Neuf', keyResults: [jsonbKR], user_id: 'x' } as never, { [KR_UUID]: 1 });
    expect(args()).toEqual({ p_okr: 'okr1', p_patch: { title: 'Neuf' }, p_key_results: [jsonbKR], p_opened: { [KR_UUID]: 1 } });
  });

  it('update sans résultats clés : la liste n’est pas envoyée, donc pas remplacée', async () => {
    supabaseMock.queueRpc('update_okr', { data: okrRow });
    await repo.update('okr1', { completed: true });
    expect(args()).toEqual({ p_okr: 'okr1', p_patch: { completed: true }, p_key_results: null, p_opened: null });
  });

  it('updateKeyResult : une saisie part en valeur, un « +1 » en écart, `id` jamais', async () => {
    supabaseMock.queueRpc('advance_key_result', { data: okrRow });
    supabaseMock.queueRpc('advance_key_result', { data: okrRow });
    await repo.updateKeyResult('okr1', KR_UUID, { currentValue: 7, id: 'forgé' } as never);
    await repo.updateKeyResult('okr1', KR_UUID, { currentValue: 6, step: 1 });
    const [typed, stepped] = supabaseMock.rpcCalls.map((c) => c.args as Record<string, unknown>);
    expect(typed).toMatchObject({ p_okr: 'okr1', p_kr: KR_UUID, p_step: null, p_patch: { currentValue: 7 } });
    expect(typed.p_patch).not.toHaveProperty('id');
    expect(stepped.p_step).toBe(1);
  });

  it('un refus remonte normalisé, sans rien écrire par un autre chemin', async () => {
    supabaseMock.queueRpc('update_okr', { data: null, error: { code: '42501', message: 'x' } });
    await expect(repo.update('okr1', { title: 'X' })).rejects.toMatchObject({ code: '42501' });
    // Migration pas encore appliquée : l'erreur se voit, aucune écriture partielle.
    supabaseMock.queueRpc('create_okr', { data: null, error: { code: 'PGRST202', message: 'not found' } });
    await expect(repo.create(input)).rejects.toBeTruthy();
    expect(supabaseMock.queries).toHaveLength(0);
  });

  it('session expirée : aucun appel', async () => {
    supabaseMock.user = null;
    await expect(repo.create(input)).rejects.toMatchObject({ code: 'not_authenticated' });
    await expect(repo.update('okr1', { title: 'X' })).rejects.toMatchObject({ code: 'not_authenticated' });
    await expect(repo.updateKeyResult('okr1', KR_UUID, { currentValue: 1 })).rejects.toMatchObject({ code: 'not_authenticated' });
    expect(supabaseMock.rpcCalls).toHaveLength(0);
  });
});
