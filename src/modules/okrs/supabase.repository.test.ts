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
const ME = () => supabaseMock.user?.id;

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

describe('SupabaseOKRsRepository — syncKRsToTable (M-1)', () => {
  it('create: rejects a non-UUID KR id before it reaches the not.in() filter', async () => {
    supabaseMock.queueTable('okrs', { data: okrRow });        // INSERT okr
    supabaseMock.queueTable('key_results', { data: null });   // upsert OK

    await expect(
      repo.create({
        title: 'X', description: '', category: 'c',
        startDate: '2026-01-01', endDate: '2026-12-31',
        keyResults: [{ ...jsonbKR, id: 'aaa","bbb")', currentValue: 0 }],
      } as never),
    ).rejects.toMatchObject({ code: 'invalid_input' });

    // upsert a eu lieu (1 requête key_results), mais JAMAIS le delete not.in
    const krQueries = supabaseMock.queries.filter((q) => q.table === 'key_results');
    expect(krQueries).toHaveLength(1);
    expect(krQueries[0].calls.some((c) => c.method === 'not')).toBe(false);
  });

  it('create: ne journalise PAS la valeur initiale du KR (état de base, pas des reps du jour)', async () => {
    supabaseMock.queueTable('okrs', { data: okrRow });
    supabaseMock.queueTable('key_results', { data: null }); // upsert
    supabaseMock.queueTable('key_results', { data: null }); // delete not.in

    await repo.create({
      title: 'X', description: '', category: 'c',
      startDate: '2026-01-01', endDate: '2026-12-31',
      keyResults: [{ ...jsonbKR, currentValue: 3 }],
    } as never);

    // Créer un KR à 3/N ne doit insérer AUCUNE ligne kr_completions — sinon le
    // dashboard afficherait « 3 KR réalisés aujourd'hui » à la création.
    expect(supabaseMock.argsOf('kr_completions', 'insert')).toBeUndefined();
  });
});

describe('SupabaseOKRsRepository — updateKeyResult & journal append-only', () => {
  function queueUpdateKRSequence(freshCurrentValue: number) {
    supabaseMock.queueTable('key_results', { data: krRow });          // snapshot maybeSingle (current 5)
    supabaseMock.queueTable('key_results', { data: null });           // UPDATE kr
    supabaseMock.queueTable('key_results', {                          // re-fetch frais
      data: [{ ...krRow, current_value: freshCurrentValue }],
    });
    supabaseMock.queueTable('okrs', { data: okrRow });                // UPDATE okrs progress
  }

  it('delta positif: inserts exactly delta rows in kr_completions (1 ligne = 1 rep)', async () => {
    queueUpdateKRSequence(7); // 5 → 7 = +2
    supabaseMock.queueTable('kr_completions', { data: null });

    await repo.updateKeyResult('okr1', KR_UUID, { currentValue: 7 });

    const rows = supabaseMock.argsOf('kr_completions', 'insert')?.[0] as Record<string, unknown>[];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ kr_id: KR_UUID, okr_id: 'okr1', user_id: ME() });
  });

  it('B18: clamps the journal write at 100 rows even for a huge delta', async () => {
    queueUpdateKRSequence(100_000); // delta 99 995 → clamp 100
    supabaseMock.queueTable('kr_completions', { data: null });

    await repo.updateKeyResult('okr1', KR_UUID, { currentValue: 100_000 });

    const rows = supabaseMock.argsOf('kr_completions', 'insert')?.[0] as Record<string, unknown>[];
    expect(rows).toHaveLength(100);
  });

  it('delta négatif: removes the most recent reps instead of inserting', async () => {
    queueUpdateKRSequence(3); // 5 → 3 = -2
    supabaseMock.queueTable('kr_completions', { data: [{ id: 'c1' }, { id: 'c2' }] }); // select récents
    supabaseMock.queueTable('kr_completions', { data: null });                          // delete

    await repo.updateKeyResult('okr1', KR_UUID, { currentValue: 3 });

    expect(supabaseMock.argsOf('kr_completions', 'order')).toEqual(['completed_at', { ascending: false }]);
    expect(supabaseMock.argsOf('kr_completions', 'limit')).toEqual([2]);
    expect(supabaseMock.argsOf('kr_completions', 'in', 1)).toEqual(['id', ['c1', 'c2']]);
  });

  it('non-UUID KR id routes to the JSONB fallback path (legacy ids)', async () => {
    // Le fallback commence par getById(okrId) → on renvoie "introuvable"
    supabaseMock.queueTable('okrs', { data: null, error: { code: 'PGRST116' } });
    await expect(
      repo.updateKeyResult('okr1', 'legacy-123', { currentValue: 1 }),
    ).rejects.toMatchObject({ code: 'not_found' });
    // Preuve du routage : aucune requête key_results directe (chemin table UUID)
    expect(supabaseMock.queries[0].table).toBe('okrs');
  });
});

// ═══════════════════════════════════════════════════════════════════
// restoreCompletions — livrée avec le contrat `useRestoreX` (R-08).
//
// Ajoutée après la campagne de tests du 2026-08-25, jamais couverte : elle
// fait partie du code qui a fait tomber la marge `functions` du glob.
// ═══════════════════════════════════════════════════════════════════
describe('SupabaseOKRsRepository — restoreCompletions (journal append-only)', () => {
  const completion = (over: Partial<{ id: string; completedAt: string }> = {}) => ({
    id: over.id ?? 'c1',
    krId: KR_UUID,
    okrId: 'okr1',
    userId: 'someone-else',
    completedAt: over.completedAt ?? '2026-03-01T08:00:00.000Z',
    krTitle: 'Lire 10 livres',
    okrTitle: 'Culture',
  });

  it('conserve les horodatages D’ORIGINE (restaurer un graphique, pas en inventer un)', async () => {
    supabaseMock.queueTable('kr_completions', { data: null });
    await repo.restoreCompletions([
      completion({ id: 'c1', completedAt: '2026-03-01T08:00:00.000Z' }),
      completion({ id: 'c2', completedAt: '2026-04-02T09:00:00.000Z' }),
    ]);

    const rows = supabaseMock.argsOf('kr_completions', 'insert')?.[0] as Array<{ completed_at: string }>;
    expect(rows.map((r) => r.completed_at)).toEqual([
      '2026-03-01T08:00:00.000Z',
      '2026-04-02T09:00:00.000Z',
    ]);
  });

  // 🔴 `user_id` vient de la SESSION, jamais du tableau reçu : sans quoi
  // restaurer deviendrait un chemin pour écrire dans le journal d'autrui.
  // La RLS le refuserait, mais la garde doit être ici aussi — c'est le même
  // raisonnement que la whitelist `mapToDb`.
  it('écrit user_id depuis la session, jamais celui porté par l’entrée restaurée', async () => {
    supabaseMock.queueTable('kr_completions', { data: null });
    await repo.restoreCompletions([completion()]);

    const rows = supabaseMock.argsOf('kr_completions', 'insert')?.[0] as Array<{ user_id: string }>;
    expect(rows[0].user_id).toBe(ME());
    expect(rows[0].user_id).not.toBe('someone-else');
  });

  it('n’écrit jamais l’id d’origine : la ligne restaurée est une nouvelle ligne', async () => {
    supabaseMock.queueTable('kr_completions', { data: null });
    await repo.restoreCompletions([completion()]);

    const rows = supabaseMock.argsOf('kr_completions', 'insert')?.[0] as Array<object>;
    expect(Object.keys(rows[0])).not.toContain('id');
  });

  it('borne à MAX_REPS_PER_WRITE, comme l’écriture normale (faille B18)', async () => {
    supabaseMock.queueTable('kr_completions', { data: null });
    await repo.restoreCompletions(
      Array.from({ length: 250 }, (_, i) => completion({ id: `c${i}` })),
    );

    const rows = supabaseMock.argsOf('kr_completions', 'insert')?.[0] as unknown[];
    expect(rows).toHaveLength(100);
  });

  it('tableau vide : aucune écriture, et pas d’INSERT à zéro ligne', async () => {
    await repo.restoreCompletions([]);
    expect(supabaseMock.queries).toHaveLength(0);
  });

  it('session absente : refuse au lieu d’écrire une ligne orpheline', async () => {
    supabaseMock.user = null;
    await expect(repo.restoreCompletions([completion()])).rejects.toMatchObject({
      code: 'not_authenticated',
    });
    expect(supabaseMock.queries).toHaveLength(0);
  });

  it('remonte une erreur normalisée', async () => {
    supabaseMock.queueTable('kr_completions', {
      data: null,
      error: { message: 'permission denied', code: '42501' },
    });
    await expect(repo.restoreCompletions([completion()])).rejects.toBeTruthy();
  });
});

describe('SupabaseOKRsRepository, écriture interrompue', () => {
  const input = {
    title: 'Culture', description: '', category: '', progress: 0, completed: false,
    keyResults: [jsonbKR], startDate: '2026-01-01', endDate: '2026-12-31',
  };

  it('create : un échec sur les résultats clés retire l objectif, sinon un second essai le doublerait', async () => {
    supabaseMock.queueTable('okrs', { data: okrRow });
    supabaseMock.queueTable('key_results', { error: { code: '42501', message: 'x' } });
    await expect(repo.create(input)).rejects.toMatchObject({ code: '42501' });
    expect(supabaseMock.argsOf('okrs', 'delete', 1)).toBeDefined();
    expect(supabaseMock.argsOf('okrs', 'eq', 1)).toEqual(['id', 'okr1']);
  });

  it('create : une restauration ne retire rien, l objectif porte déjà ses résultats clés en JSON', async () => {
    supabaseMock.queueTable('okrs', { data: okrRow });
    supabaseMock.queueTable('key_results', { error: { code: '42501', message: 'x' } });
    await expect(repo.create(input, { restoreId: 'okr1' })).rejects.toMatchObject({ code: '42501' });
    expect(supabaseMock.callsFor('okrs', 1)).toEqual([]);
  });

  it('update : session expirée, rien n est écrit et l erreur remonte', async () => {
    supabaseMock.user = null;
    supabaseMock.queueTable('okrs', { data: okrRow });
    supabaseMock.queueTable('key_results', { data: [krRow] });
    await expect(repo.update('okr1', { keyResults: [jsonbKR] })).rejects.toMatchObject({ code: 'not_authenticated' });
    expect(supabaseMock.queries.some((q) => q.calls.some((c) => c.method === 'update'))).toBe(false);
  });
});
