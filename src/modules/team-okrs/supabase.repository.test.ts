import { describe, it, expect, beforeEach, vi } from 'vitest';
import { supabaseMock } from '@/test/supabase-mock';

vi.mock('@/lib/supabase', async () => {
  const { supabaseMock: mock } = await import('@/test/supabase-mock');
  return { supabase: mock.client };
});
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

import { SupabaseTeamOKRsRepository } from './supabase.repository';

const repo = new SupabaseTeamOKRsRepository();

const okrRow = {
  id: 'o1', org_id: 'org1', title: 'Croissance', description: 'desc', category_id: 'cat1',
  start_date: '2026-07-01', end_date: '2026-09-30', created_by: 'u1',
  created_at: '2026-07-01T10:00:00.000Z',
};

const krRow = {
  id: 'kr1', okr_id: 'o1', org_id: 'org1', title: 'MRR', current_value: 5,
  target_value: 10, unit: 'k€', assignee_id: 'u2', completed: false,
  completed_at: null, weight: 3, estimated_time: 45,
};

beforeEach(() => supabaseMock.reset());

describe('SupabaseTeamOKRsRepository — getAll', () => {
  it('getAll: agrège OKR + KR + rattachements équipes, tous scopés org_id', async () => {
    supabaseMock.queueTable('team_okrs', { data: [okrRow] });
    supabaseMock.queueTable('team_key_results', { data: [krRow] });
    supabaseMock.queueTable('team_okr_teams', { data: [{ okr_id: 'o1', team_id: 't1' }] });
    supabaseMock.queueTable('team_okr_members', { data: [] });

    const result = await repo.getAll('org1');

    expect(supabaseMock.argsOf('team_okrs', 'eq')).toEqual(['org_id', 'org1']);
    expect(supabaseMock.argsOf('team_okrs', 'order')).toEqual(['created_at', { ascending: false }]);
    // M1 (audit 2026-09-23) : plus de plafond silencieux à 200, une lecture paginée.
    expect(supabaseMock.argsOf('team_okrs', 'range')).toEqual([0, 999]);
    expect(supabaseMock.argsOf('team_key_results', 'eq')).toEqual(['org_id', 'org1']);
    expect(supabaseMock.argsOf('team_okr_teams', 'select')).toEqual(['okr_id, team_id']);
    expect(supabaseMock.argsOf('team_okr_teams', 'eq')).toEqual(['org_id', 'org1']);

    expect(result).toEqual([{
      id: 'o1', orgId: 'org1', title: 'Croissance', description: 'desc', categoryId: 'cat1',
      startDate: '2026-07-01', endDate: '2026-09-30', createdBy: 'u1',
      createdAt: okrRow.created_at, teamIds: ['t1'],
      // Mig. 205 : colonne absente de la ligne, audience déduite des liens.
      audience: 'teams', memberIds: [],
      // Mig. 160 : absent de la ligne, rendu neutre.
      parentOkrId: null,
      keyResults: [{
        id: 'kr1', okrId: 'o1', orgId: 'org1', title: 'MRR', currentValue: 5,
        targetValue: 10, unit: 'k€', assigneeId: 'u2', completed: false,
        completedAt: null, weight: 3, estimatedTime: 45,
        progressMode: 'manual', contributorIds: [],
        // Mig. 160 : état du dernier point d'étape — null tant qu'aucun n'est posé.
        health: null, healthUpdatedAt: null,
      }],
    }]);
  });

  it('getAll: gardes de lecture — target_value ≤ 0 → 1 (B17), weight clampé [1,10], estimated_time ≤ 0 → 30', async () => {
    supabaseMock.queueTable('team_okrs', { data: [okrRow] });
    supabaseMock.queueTable('team_key_results', {
      data: [
        { ...krRow, id: 'a', target_value: 0, weight: 99, estimated_time: 0 },
        { ...krRow, id: 'b', target_value: -5, weight: null, estimated_time: null, unit: null },
      ],
    });
    supabaseMock.queueTable('team_okr_teams', { data: [] });

    const [okr] = await repo.getAll('org1');
    const [a, b] = okr.keyResults;
    expect(a.targetValue).toBe(1);
    expect(a.weight).toBe(10);
    expect(a.estimatedTime).toBe(30);
    expect(b.targetValue).toBe(1);
    expect(b.weight).toBe(1);
    expect(b.estimatedTime).toBe(30);
    expect(b.unit).toBeUndefined();
    expect(okr.teamIds).toEqual([]); // aucun rattachement = objectif d'entreprise
  });

  it('getAll: les liens équipes et personnes au-delà de 1 000 lignes sont lus', async () => {
    const page = <T,>(row: T) => Array.from({ length: 1000 }, () => row);
    supabaseMock.queueTable('team_okrs', { data: [okrRow] });
    supabaseMock.queueTable('team_key_results', { data: [] });
    supabaseMock.queueTable('team_okr_teams', { data: page({ okr_id: 'autre', team_id: 't0' }) });
    supabaseMock.queueTable('team_okr_teams', { data: [{ okr_id: 'o1', team_id: 't1' }] });
    supabaseMock.queueTable('team_okr_members', { data: page({ okr_id: 'autre', user_id: 'u0' }) });
    supabaseMock.queueTable('team_okr_members', { data: [{ okr_id: 'o1', user_id: 'u7' }] });

    const [okr] = await repo.getAll('org1');
    expect(okr.teamIds).toEqual(['t1']);
    expect(okr.memberIds).toEqual(['u7']);
  });

  it('getAll: [] sans requêtes KR/équipes quand aucun OKR', async () => {
    supabaseMock.queueTable('team_okrs', { data: [] });
    expect(await repo.getAll('org1')).toEqual([]);
    expect(supabaseMock.queries).toHaveLength(1); // seulement team_okrs
  });

  it('getAll: normalise les erreurs DB (okrs, krs, liens)', async () => {
    supabaseMock.queueTable('team_okrs', { data: null, error: { message: 'boom', code: '42P01' } });
    await expect(repo.getAll('org1')).rejects.toBeTruthy();

    supabaseMock.reset();
    supabaseMock.queueTable('team_okrs', { data: [okrRow] });
    supabaseMock.queueTable('team_key_results', { data: null, error: { message: 'boom', code: '42P01' } });
    await expect(repo.getAll('org1')).rejects.toBeTruthy();

    supabaseMock.reset();
    supabaseMock.queueTable('team_okrs', { data: [okrRow] });
    supabaseMock.queueTable('team_key_results', { data: [] });
    supabaseMock.queueTable('team_okr_teams', { data: null, error: { message: 'boom', code: '42P01' } });
    await expect(repo.getAll('org1')).rejects.toBeTruthy();
  });
});

// Équipes, personnes et KR partent avec l'objectif : une transaction (mig. 296).
const rpcArgs = (fn: string) => supabaseMock.rpcCalls.filter((c) => c.fn === fn).map((c) => c.args as Record<string, unknown>);
const created = (ids: string[] = []) =>
  supabaseMock.queueRpc('create_team_okr', { data: { id: 'o9', created_at: '2026-07-01T10:00:00Z', key_result_ids: ids } });

describe('SupabaseTeamOKRsRepository, create', () => {
  it('create : un seul appel, KR normalisés, équipes sans doublon, aucune table touchée', async () => {
    created(['k1', 'k2']);
    const result = await repo.create('org1', {
      title: 'Croissance', description: 'desc', categoryId: 'cat1',
      startDate: '2026-07-01', endDate: '2026-09-30', teamIds: ['t1', 't1', 't2'],
      keyResults: [
        { title: 'MRR', targetValue: 10, currentValue: 25, unit: 'k€', weight: 3, estimatedTime: 45.4 },
        { title: 'Défauts', targetValue: 0, currentValue: -3 },
      ],
    });

    expect(supabaseMock.queries).toHaveLength(0);
    expect(supabaseMock.rpcCalls).toHaveLength(1);
    const [args] = rpcArgs('create_team_okr');
    expect(args).toMatchObject({
      p_org: 'org1', p_team_ids: ['t1', 't2'], p_member_ids: [],
      p_okr: { title: 'Croissance', description: 'desc', category_id: 'cat1', start_date: '2026-07-01', end_date: '2026-09-30', audience: 'teams', parent_okr_id: null },
    });
    expect(args.p_key_results).toEqual([
      { title: 'MRR', current_value: 10, target_value: 10, unit: 'k€', assignee_id: null, weight: 3, estimated_time: 45, progress_mode: 'manual', contributor_ids: [] },
      { title: 'Défauts', current_value: 0, target_value: 1, unit: null, assignee_id: null, weight: 1, estimated_time: 30, progress_mode: 'manual', contributor_ids: [] },
    ]);
    expect(result).toMatchObject({ id: 'o9', createdBy: supabaseMock.user?.id, teamIds: ['t1', 't2'], createdAt: '2026-07-01T10:00:00Z' });
    expect(result.keyResults.map((k) => [k.id, k.okrId, k.completed, k.completedAt])).toEqual([
      ['k1', 'o9', true, '2026-07-01T10:00:00Z'],
      ['k2', 'o9', false, null],
    ]);
  });

  it('create : 20 équipes au plus ; personnes seulement en « Personnaliser »', async () => {
    created();
    created();
    await repo.create('org1', { title: 'X', keyResults: [], teamIds: Array.from({ length: 30 }, (_, i) => `t${i}`), audience: 'teams', memberIds: ['u2'] });
    await repo.create('org1', { title: 'X', keyResults: [], audience: 'custom', memberIds: ['u2', 'u2', 'u3'] });
    const [teams, custom] = rpcArgs('create_team_okr');
    expect(teams.p_team_ids).toHaveLength(20);
    expect(teams.p_member_ids).toEqual([]);
    expect(custom).toMatchObject({ p_team_ids: [], p_member_ids: ['u2', 'u3'], p_okr: { audience: 'custom' } });
  });

  it('create : rejette si non authentifié, sans appel ; erreur DB → rejet normalisé', async () => {
    supabaseMock.user = null;
    await expect(repo.create('org1', { title: 'X', keyResults: [] })).rejects.toMatchObject({ code: 'not_authenticated' });
    expect(supabaseMock.rpcCalls).toHaveLength(0);

    supabaseMock.reset();
    supabaseMock.queueRpc('create_team_okr', { data: null, error: { message: 'denied', code: '42501' } });
    await expect(repo.create('org1', { title: 'X', keyResults: [] })).rejects.toMatchObject({ code: '42501' });
  });
});

describe('SupabaseTeamOKRsRepository — update / remove', () => {
  it('update : patch whitelisté, "" → null, `null` pour les listes à ne pas toucher', async () => {
    await repo.update('o1', { title: 'Nouveau', description: '', categoryId: 'cat2', startDate: '', endDate: '2026-12-31' });
    expect(rpcArgs('update_team_okr')).toEqual([{
      p_okr: 'o1',
      p_patch: { title: 'Nouveau', description: null, category_id: 'cat2', start_date: null, end_date: '2026-12-31' },
      p_team_ids: null, p_member_ids: null, p_key_results: null, p_opened: null,
    }]);
  });

  it('update : rien à changer → aucun appel', async () => {
    await repo.update('o1', {});
    expect(supabaseMock.queries.length + supabaseMock.rpcCalls.length).toBe(0);
  });

  it('update : objectif, audience et KR dans le même appel, 10 KR au plus', async () => {
    await repo.update('o1', {
      title: 'x', audience: 'custom', teamIds: ['t2', 't2'], memberIds: ['u1', 'u1', 'u2'],
      keyResults: [{ id: 'kr1', title: 'MRR', targetValue: 10, currentValue: 4 }, ...Array.from({ length: 14 }, (_, i) => ({ title: `KR ${i}`, targetValue: 5 }))],
      openedKrValues: { kr1: 4 },
    });
    expect(supabaseMock.queries).toHaveLength(0);
    expect(supabaseMock.rpcCalls).toHaveLength(1);
    const [args] = rpcArgs('update_team_okr');
    expect(args).toMatchObject({ p_patch: { title: 'x', audience: 'custom' }, p_team_ids: ['t2'], p_member_ids: ['u1', 'u2'], p_opened: { kr1: 4 } });
    const krs = args.p_key_results as Record<string, unknown>[];
    expect(krs).toHaveLength(10);
    expect(krs[0]).toMatchObject({ id: 'kr1', current_value: 4, target_value: 10 });
    expect(krs[1]).toMatchObject({ id: null, title: 'KR 0' });
  });

  it('update : hors « Personnaliser » la liste des personnes se vide ; un refus garde son code', async () => {
    await repo.update('o1', { audience: 'teams', memberIds: ['u1'], teamIds: [] });
    expect(rpcArgs('update_team_okr')[0]).toMatchObject({ p_team_ids: [], p_member_ids: [] });

    supabaseMock.queueRpc('update_team_okr', { data: null, error: { code: 'P0001', message: 'kr_value_changed' } });
    await expect(repo.update('o1', { keyResults: [] })).rejects.toMatchObject({ code: 'kr_value_changed' });
  });

  // Mig. 193 : « supprimer » passe par la CORBEILLE. Un DELETE direct
  // effacerait KR, points d'étape et liens de projets sans retour possible.
  it('remove: met à la corbeille par RPC, jamais de DELETE ; erreur DB → rejet normalisé', async () => {
    supabaseMock.queueRpc('trash_team_okr', { data: null });
    await repo.remove('o1');
    expect(supabaseMock.rpcCalls.find((c) => c.fn === 'trash_team_okr')?.args).toEqual({ p_okr: 'o1' });
    expect(supabaseMock.callsFor('team_okrs')).toHaveLength(0);

    supabaseMock.queueRpc('trash_team_okr', { data: null, error: { message: 'forbidden', code: '42501' } });
    await expect(repo.remove('o1')).rejects.toBeTruthy();
  });

  it('getTrash / restore / purge : trois RPC, mappage camelCase', async () => {
    supabaseMock.queueRpc('get_team_okr_trash', {
      data: [{ id: 'o1', title: 'T4', deleted_at: '2026-09-20T10:00:00Z', deleted_by: 'u1', created_by: 'u2' }],
    });
    expect(await repo.getTrash('org1')).toEqual([
      { id: 'o1', title: 'T4', deletedAt: '2026-09-20T10:00:00Z', deletedBy: 'u1', createdBy: 'u2' },
    ]);
    supabaseMock.queueRpc('restore_team_okr', { data: null });
    await repo.restore('o1');
    supabaseMock.queueRpc('purge_team_okr', { data: null });
    await repo.purge('o1');
    expect(supabaseMock.rpcCalls.map((c) => c.fn)).toEqual(['get_team_okr_trash', 'restore_team_okr', 'purge_team_okr']);
  });
});

describe('SupabaseTeamOKRsRepository — key results', () => {
  it('updateKeyResult: patch whitelisté avec clamps (weight, estimatedTime) et completed_at dérivé', async () => {
    supabaseMock.queueTable('team_key_results', { data: [{ id: 'kr1' }] });
    await repo.updateKeyResult('kr1', {
      title: 'MRR', currentValue: 7, targetValue: 12, unit: '',
      assigneeId: null, weight: 42, estimatedTime: -5, completed: true,
    });

    const patch = supabaseMock.argsOf('team_key_results', 'update')?.[0] as Record<string, unknown>;
    expect(patch.title).toBe('MRR');
    expect(patch.current_value).toBe(7);
    expect(patch.target_value).toBe(12);
    expect(patch.unit).toBeNull();      // '' → null
    expect(patch.assignee_id).toBeNull();
    expect(patch.weight).toBe(10);      // clampé
    expect(patch.estimated_time).toBe(30); // ≤ 0 → défaut
    expect(patch.completed).toBe(true);
    expect(typeof patch.completed_at).toBe('string');
    expect(supabaseMock.argsOf('team_key_results', 'eq')).toEqual(['id', 'kr1']);
  });

  it('updateKeyResult: targetValue ≤ 0 refusé (B17) ; completed false → completed_at null', async () => {
    supabaseMock.queueTable('team_key_results', { data: [{ id: 'kr1' }] });
    await repo.updateKeyResult('kr1', { targetValue: 0, completed: false });

    const patch = supabaseMock.argsOf('team_key_results', 'update')?.[0] as Record<string, unknown>;
    expect(patch).toEqual({ completed: false, completed_at: null }); // pas de target_value
  });

  it('updateKeyResult: normalise les erreurs DB', async () => {
    supabaseMock.queueTable('team_key_results', { data: null, error: { message: 'denied', code: '42501' } });
    await expect(repo.updateKeyResult('kr1', { title: 'X' })).rejects.toBeTruthy();
  });

  it('updateKeyResult : la valeur vue part en condition de la même écriture', async () => {
    supabaseMock.queueTable('team_key_results', { data: [{ id: 'kr1' }] });
    await repo.updateKeyResult('kr1', { currentValue: 7 }, 5);
    const eqs = supabaseMock.callsFor('team_key_results').filter((c) => c.method === 'eq').map((c) => c.args);
    expect(eqs).toEqual([['id', 'kr1'], ['current_value', 5]]);
    expect(supabaseMock.queries).toHaveLength(1);
  });

  it('updateKeyResult : zéro ligne n’est jamais un succès, et le motif est le bon', async () => {
    supabaseMock.queueTable('team_key_results', { data: [] });
    supabaseMock.queueTable('team_key_results', { data: { current_value: 6 } });
    await expect(repo.updateKeyResult('kr1', { currentValue: 7 }, 5)).rejects.toMatchObject({ code: 'kr_value_changed' });

    supabaseMock.queueTable('team_key_results', { data: [] });
    supabaseMock.queueTable('team_key_results', { data: { current_value: 5 } });
    await expect(repo.updateKeyResult('kr1', { currentValue: 7 }, 5)).rejects.toMatchObject({ code: 'not_allowed' });

    supabaseMock.queueTable('team_key_results', { data: [] });
    await expect(repo.updateKeyResult('kr1', { title: 'X' })).rejects.toMatchObject({ code: 'not_allowed' });
  });
});
