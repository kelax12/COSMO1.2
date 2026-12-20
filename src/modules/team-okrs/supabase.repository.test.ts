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

describe('SupabaseTeamOKRsRepository — create', () => {
  it('create: created_by = auth.uid, org_id = paramètre ; KR normalisés (clamps) et liens équipes insérés', async () => {
    supabaseMock.queueTable('team_okrs', { data: okrRow });
    supabaseMock.queueTable('team_okr_teams', { data: null });
    supabaseMock.queueTable('team_key_results', { data: [krRow] });

    const result = await repo.create('org1', {
      title: 'Croissance', description: 'desc', categoryId: 'cat1',
      startDate: '2026-07-01', endDate: '2026-09-30',
      teamIds: ['t1', 't1', 't2'], // doublon : dédupliqué
      keyResults: [{ title: 'MRR', targetValue: 10, currentValue: 25, unit: 'k€', weight: 3, estimatedTime: 45.4 }],
    });

    const okrInsert = supabaseMock.argsOf('team_okrs', 'insert')?.[0] as Record<string, unknown>;
    // L'id est généré côté client (plus de SELECT de représentation — bug #9).
    expect(typeof okrInsert.id).toBe('string');
    expect(okrInsert).toEqual({
      id: okrInsert.id,
      org_id: 'org1', created_by: supabaseMock.user?.id, title: 'Croissance',
      description: 'desc', category_id: 'cat1', start_date: '2026-07-01', end_date: '2026-09-30',
      // Mig. 205 : l'audience part avec l'insertion, jamais après les liens.
      audience: 'teams',
    });

    const links = supabaseMock.argsOf('team_okr_teams', 'insert')?.[0] as Record<string, unknown>[];
    expect(links).toEqual([
      { okr_id: okrInsert.id, org_id: 'org1', team_id: 't1' },
      { okr_id: okrInsert.id, org_id: 'org1', team_id: 't2' },
    ]);

    const [krInsert] = supabaseMock.argsOf('team_key_results', 'insert')?.[0] as Record<string, unknown>[];
    expect(krInsert.okr_id).toBe(okrInsert.id);
    expect(krInsert.org_id).toBe('org1');
    expect(krInsert.current_value).toBe(10); // clampé sur target (25 → 10)
    expect(krInsert.target_value).toBe(10);
    expect(krInsert.weight).toBe(3);
    expect(krInsert.estimated_time).toBe(45); // arrondi
    expect(krInsert.completed).toBe(true);    // current >= target
    expect(typeof krInsert.completed_at).toBe('string');

    expect(result.teamIds).toEqual(['t1', 't2']);
    expect(result.keyResults).toHaveLength(1);
  });

  it('create: les KR d’un lot portent des created_at strictement croissants (PAR-03)', async () => {
    supabaseMock.queueTable('team_okrs', { data: okrRow });
    supabaseMock.queueTable('team_key_results', { data: [] });

    await repo.create('org1', {
      title: 'Ordre',
      keyResults: ['un', 'deux', 'trois'].map((title) => ({ title, targetValue: 1 })),
    });

    const rows = supabaseMock.argsOf('team_key_results', 'insert')?.[0] as { title: string; created_at: string }[];
    expect(rows.map((r) => r.title)).toEqual(['un', 'deux', 'trois']);
    const instants = rows.map((r) => Date.parse(r.created_at));
    expect(instants[1]).toBeGreaterThan(instants[0]);
    expect(instants[2]).toBeGreaterThan(instants[1]);
  });

  it('create: sans équipes ni KR → un seul INSERT (team_okrs)', async () => {
    supabaseMock.queueTable('team_okrs', { data: okrRow });
    const result = await repo.create('org1', { title: 'Simple', keyResults: [] });

    expect(supabaseMock.queries.map((q) => q.table)).toEqual(['team_okrs']);
    expect(result.teamIds).toEqual([]);
    expect(result.keyResults).toEqual([]);
  });

  it('create: cap 20 équipes rattachées', async () => {
    supabaseMock.queueTable('team_okrs', { data: okrRow });
    supabaseMock.queueTable('team_okr_teams', { data: null });
    await repo.create('org1', {
      title: 'X', keyResults: [],
      teamIds: Array.from({ length: 30 }, (_, i) => `t${i}`),
    });

    const links = supabaseMock.argsOf('team_okr_teams', 'insert')?.[0] as unknown[];
    expect(links).toHaveLength(20);
  });

  it('create: KR — target ≤ 0 → 1, current négatif → 0, incomplet sans completed_at', async () => {
    supabaseMock.queueTable('team_okrs', { data: okrRow });
    supabaseMock.queueTable('team_key_results', { data: [] });
    await repo.create('org1', {
      title: 'X',
      keyResults: [{ title: 'KR', targetValue: 0, currentValue: -3 }],
    });

    const [kr] = supabaseMock.argsOf('team_key_results', 'insert')?.[0] as Record<string, unknown>[];
    expect(kr.target_value).toBe(1);
    expect(kr.current_value).toBe(0);
    expect(kr.weight).toBe(1);        // défaut
    expect(kr.estimated_time).toBe(30); // défaut
    expect(kr.completed).toBe(false);
    expect(kr.completed_at).toBeNull();
  });

  it('create: rejette si non authentifié, sans INSERT ; erreur DB → rejet normalisé', async () => {
    supabaseMock.user = null;
    await expect(repo.create('org1', { title: 'X', keyResults: [] })).rejects.toMatchObject({ code: 'not_authenticated' });
    expect(supabaseMock.queries).toHaveLength(0);

    supabaseMock.reset();
    supabaseMock.queueTable('team_okrs', { data: null, error: { message: 'denied', code: '42501' } });
    await expect(repo.create('org1', { title: 'X', keyResults: [] })).rejects.toBeTruthy();
  });
});

describe('SupabaseTeamOKRsRepository — update / remove', () => {
  it('update: patch whitelisté ciblé par id ; "" → null sur les champs optionnels', async () => {
    supabaseMock.queueTable('team_okrs', { data: null });
    await repo.update('o1', { title: 'Nouveau', description: '', categoryId: 'cat2', startDate: '', endDate: '2026-12-31' });

    const patch = supabaseMock.argsOf('team_okrs', 'update')?.[0] as Record<string, unknown>;
    expect(patch).toEqual({
      title: 'Nouveau', description: null, category_id: 'cat2', start_date: null, end_date: '2026-12-31',
    });
    expect(supabaseMock.argsOf('team_okrs', 'eq')).toEqual(['id', 'o1']);
  });

  it('update: patch vide sans teamIds → aucune requête', async () => {
    await repo.update('o1', {});
    expect(supabaseMock.queries).toHaveLength(0);
  });

  // Mig. 212 (E-3) : l'audience se remplace d'UN bloc, par la RPC qui vérifie
  // le droit AVANT tout changement. En deux requêtes (supprimer, réinsérer), un
  // manager qui ne voyait l'OKR que par son audience perdait ce droit entre les
  // deux et l'OKR se refermait.
  it('update: teamIds remplace l\'ensemble par set_team_okr_links (dédupliqué, cap 20), jamais en écriture directe', async () => {
    await repo.update('o1', { teamIds: ['t2', 't2', 't3'] });

    expect(supabaseMock.rpcCalls.find((c) => c.fn === 'set_team_okr_links')?.args).toEqual({
      p_okr: 'o1',
      p_team_ids: ['t2', 't3'],
      p_member_ids: null,
    });
    expect(supabaseMock.queries.filter((q) => q.table === 'team_okr_teams' || q.table === 'team_okr_members')).toHaveLength(0);
  });

  it('update: personnes nommées seulement en audience custom ; [] vide la liste ; erreur RPC → rejet normalisé', async () => {
    await repo.update('o1', { audience: 'custom', memberIds: ['u1', 'u1', 'u2'] });
    expect(supabaseMock.rpcCalls.slice(-1)[0]?.args).toEqual({ p_okr: 'o1', p_team_ids: null, p_member_ids: ['u1', 'u2'] });

    await repo.update('o1', { audience: 'teams', memberIds: ['u1'], teamIds: [] });
    expect(supabaseMock.rpcCalls.slice(-1)[0]?.args).toEqual({ p_okr: 'o1', p_team_ids: [], p_member_ids: [] });

    supabaseMock.queueRpc('set_team_okr_links', { error: { code: '42501', message: 'not_allowed' } });
    await expect(repo.update('o1', { teamIds: ['t1'] })).rejects.toBeTruthy();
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
    supabaseMock.queueTable('team_key_results', { data: null });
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
    supabaseMock.queueTable('team_key_results', { data: null });
    await repo.updateKeyResult('kr1', { targetValue: 0, completed: false });

    const patch = supabaseMock.argsOf('team_key_results', 'update')?.[0] as Record<string, unknown>;
    expect(patch).toEqual({ completed: false, completed_at: null }); // pas de target_value
  });

  it('updateKeyResult: normalise les erreurs DB', async () => {
    supabaseMock.queueTable('team_key_results', { data: null, error: { message: 'denied', code: '42501' } });
    await expect(repo.updateKeyResult('kr1', { title: 'X' })).rejects.toBeTruthy();
  });

  it('syncKeyResults: supprime les KR retirés, met à jour les existants, insère les nouveaux (cap 10)', async () => {
    supabaseMock.queueTable('team_key_results', { data: [{ id: 'kr1' }, { id: 'kr-removed' }] }); // existants
    supabaseMock.queueTable('team_key_results', { data: null }); // delete
    supabaseMock.queueTable('team_key_results', { data: null }); // update kr1
    supabaseMock.queueTable('team_key_results', { data: null }); // insert nouveau
    await repo.syncKeyResults('o1', 'org1', [
      { id: 'kr1', title: 'MRR', targetValue: 10, currentValue: 10 },
      { title: 'Nouveau KR', targetValue: 5, currentValue: 2 },
    ]);

    // 1. Lecture des existants scopée sur l'OKR.
    expect(supabaseMock.argsOf('team_key_results', 'select', 0)).toEqual(['id']);
    expect(supabaseMock.argsOf('team_key_results', 'eq', 0)).toEqual(['okr_id', 'o1']);

    // 2. Suppression des KR retirés uniquement.
    expect(supabaseMock.argsOf('team_key_results', 'in', 1)).toEqual(['id', ['kr-removed']]);

    // 3. Update du KR existant (complété : current >= target).
    const updatePatch = supabaseMock.argsOf('team_key_results', 'update', 2)?.[0] as Record<string, unknown>;
    expect(updatePatch.completed).toBe(true);
    expect(typeof updatePatch.completed_at).toBe('string');
    expect(supabaseMock.argsOf('team_key_results', 'eq', 2)).toEqual(['id', 'kr1']);

    // 4. Insert du nouveau KR avec okr_id/org_id venus des paramètres.
    const inserted = supabaseMock.argsOf('team_key_results', 'insert', 3)?.[0] as Record<string, unknown>;
    expect(inserted.okr_id).toBe('o1');
    expect(inserted.org_id).toBe('org1');
    expect(inserted.title).toBe('Nouveau KR');
    expect(inserted.completed).toBe(false);
    expect(inserted.completed_at).toBeNull();
  });

  it('syncKeyResults: un id inconnu est traité comme un INSERT (pas d\'update aveugle)', async () => {
    supabaseMock.queueTable('team_key_results', { data: [] }); // aucun existant
    supabaseMock.queueTable('team_key_results', { data: null }); // insert
    await repo.syncKeyResults('o1', 'org1', [
      { id: 'forged-id', title: 'KR', targetValue: 5 },
    ]);

    const tables = supabaseMock.queries.filter((q) => q.table === 'team_key_results');
    expect(tables).toHaveLength(2); // select + insert, pas de delete ni update
    expect(supabaseMock.argsOf('team_key_results', 'insert', 1)).toBeTruthy();
    expect(supabaseMock.argsOf('team_key_results', 'update', 1)).toBeUndefined();
  });

  it('syncKeyResults: borne à 10 KR', async () => {
    supabaseMock.queueTable('team_key_results', { data: [] });
    for (let i = 0; i < 10; i++) supabaseMock.queueTable('team_key_results', { data: null });
    await repo.syncKeyResults('o1', 'org1',
      Array.from({ length: 15 }, (_, i) => ({ title: `KR ${i}`, targetValue: 5 })),
    );

    const inserts = supabaseMock.queries.filter(
      (q) => q.table === 'team_key_results' && q.calls.some((c) => c.method === 'insert'),
    );
    expect(inserts).toHaveLength(10);
  });

  it('syncKeyResults: normalise les erreurs DB (lecture des existants)', async () => {
    supabaseMock.queueTable('team_key_results', { data: null, error: { message: 'boom', code: '42P01' } });
    await expect(repo.syncKeyResults('o1', 'org1', [])).rejects.toBeTruthy();
  });
});

describe('SupabaseTeamOKRsRepository — audience (mig. 205)', () => {
  it('create « Personnaliser » : audience posée à l’insertion, personnes insérées', async () => {
    supabaseMock.queueTable('team_okrs', { data: okrRow });
    supabaseMock.queueTable('team_okr_members', { data: null });

    await repo.create('org1', { title: 'Confidentiel', audience: 'custom', memberIds: ['u2', 'u2', 'u3'], keyResults: [] });

    const okrInsert = supabaseMock.argsOf('team_okrs', 'insert')?.[0] as Record<string, unknown>;
    expect(okrInsert.audience).toBe('custom');
    expect(supabaseMock.argsOf('team_okr_members', 'insert')?.[0]).toEqual([
      { okr_id: okrInsert.id, org_id: 'org1', user_id: 'u2' },
      { okr_id: okrInsert.id, org_id: 'org1', user_id: 'u3' },
    ]);
  });

  it('personnes ignorées hors « Personnaliser »', async () => {
    supabaseMock.queueTable('team_okrs', { data: okrRow });
    await repo.create('org1', { title: 'Public', audience: 'org', memberIds: ['u2'], keyResults: [] });
    expect(supabaseMock.queries.map((q) => q.table)).toEqual(['team_okrs']);
  });

  // Ordre GLOBAL entre `from()` et `rpc()` : les liens passent par une RPC
  // depuis la mig. 212, et le mock range tables et RPC dans deux listes.
  // `invocationCallOrder` des deux espions est la seule horloge commune.
  const ordreRpcLiens = () => {
    const i = supabaseMock.rpcCalls.findIndex((c) => c.fn === 'set_team_okr_links');
    return supabaseMock.client.rpc.mock.invocationCallOrder[i];
  };

  it('🔴 fermer : l’audience part dans le PREMIER update, avant les liens', async () => {
    await repo.update('o1', { title: 'x', audience: 'custom', teamIds: [], memberIds: ['u2'] });

    expect(supabaseMock.queries[0].table).toBe('team_okrs');
    expect(supabaseMock.argsOf('team_okrs', 'update')?.[0]).toEqual({ title: 'x', audience: 'custom' });
    expect(supabaseMock.client.from.mock.invocationCallOrder[0]).toBeLessThan(ordreRpcLiens());
  });

  it('🔴 rouvrir à toute l’entreprise : l’audience part en DERNIER, liens déjà retirés', async () => {
    await repo.update('o1', { audience: 'org', teamIds: [], memberIds: [] });

    expect(supabaseMock.rpcCalls.find((c) => c.fn === 'set_team_okr_links')?.args)
      .toEqual({ p_okr: 'o1', p_team_ids: [], p_member_ids: [] });
    const ordresFrom = supabaseMock.client.from.mock.invocationCallOrder;
    expect(ordresFrom.slice(-1)[0]).toBeGreaterThan(ordreRpcLiens());
    expect(supabaseMock.queries.slice(-1)[0]?.calls.find((c) => c.method === 'update')?.args[0]).toEqual({ audience: 'org' });
  });
});
