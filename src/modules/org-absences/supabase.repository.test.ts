import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabaseMock } from '@/test/supabase-mock';

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabase-mock')).supabaseMock.client,
}));

import { SupabaseOrgAbsencesRepository } from './supabase.repository';

const repo = new SupabaseOrgAbsencesRepository();
const DB_ERROR = { message: 'boom', code: '42P01' };
const input = { userId: 'u', startDay: '2027-01-04', endDay: '2027-01-08', changes: [], requestCover: true };

beforeEach(() => supabaseMock.reset());

describe('SupabaseOrgAbsencesRepository', () => {
  it('lit les colonnes utiles d’une organisation, bornées, et les mappe', async () => {
    supabaseMock.queueTable('org_absences', {
      data: [{ id: 'a', org_id: 'o', user_id: 'u', start_day: '2027-01-04', end_day: '2027-01-08', cover_requested_at: null }],
    });
    expect(await repo.getAbsences('o')).toEqual([
      { id: 'a', orgId: 'o', userId: 'u', startDay: '2027-01-04', endDay: '2027-01-08', coverRequestedAt: null },
    ]);
    const calls = supabaseMock.queries[0].calls;
    expect(calls).toContainEqual({ method: 'select', args: ['id, org_id, user_id, start_day, end_day, cover_requested_at'] });
    expect(calls).toContainEqual({ method: 'eq', args: ['org_id', 'o'] });
    expect(calls).toContainEqual({ method: 'limit', args: [2000] });
  });

  it('« mes absences » : filtre sur soi, la RLS laissant lire les collègues', async () => {
    supabaseMock.queueTable('org_absences', { data: [] });
    expect(await repo.getMyAbsences()).toEqual([]);
    expect(supabaseMock.queries[0].calls).toContainEqual({ method: 'eq', args: ['user_id', supabaseMock.user?.id] });
  });

  it('enregistre par la RPC, jamais par la table', async () => {
    supabaseMock.queueRpc('save_org_absence', { data: 'a' });
    const changes = [{ kind: 'task', id: 't', action: 'reassign', to: 'v' }] as const;
    expect(await repo.saveAbsence('o', { ...input, changes: [...changes] })).toBe('a');
    expect(supabaseMock.rpcCalls).toEqual([{
      fn: 'save_org_absence',
      args: {
        p_org: 'o', p_user: 'u', p_start: '2027-01-04', p_end: '2027-01-08',
        p_absence: null, p_changes: changes, p_request_cover: true,
        p_expected_start: null, p_expected_end: null, p_expected_request: null,
      },
    }]);
    expect(supabaseMock.queries).toEqual([]);
  });

  it('modification : envoie l’absence telle que lue, la demande au caractère près', async () => {
    supabaseMock.queueRpc('save_org_absence', { data: 'a' });
    const saved = { id: 'a', startDay: '2027-01-04', endDay: '2027-01-06', coverRequestedAt: '2026-12-22T10:00:00.123456+00:00' };
    await repo.saveAbsence('o', { ...input, saved });
    expect(supabaseMock.rpcCalls[0].args).toMatchObject({
      p_absence: 'a', p_end: '2027-01-08',
      p_expected_start: '2027-01-04', p_expected_end: '2027-01-06', p_expected_request: saved.coverRequestedAt,
    });
  });

  it('un refus métier garde son code', async () => {
    supabaseMock.queueRpc('save_org_absence', { error: { code: 'P0001', message: 'absence_overlap' } });
    await expect(repo.saveAbsence('o', input)).rejects.toMatchObject({ code: 'absence_overlap' });
  });

  it('supprime par identifiant et propage les erreurs', async () => {
    supabaseMock.queueTable('org_absences', { data: [{ id: 'a' }] });
    await repo.deleteAbsence('a');
    expect(supabaseMock.queries).toHaveLength(1);
    expect(supabaseMock.queries[0].calls).toContainEqual({ method: 'select', args: ['id'] });
    expect(supabaseMock.queries[0].calls).toContainEqual({ method: 'eq', args: ['id', 'a'] });
    supabaseMock.queueTable('org_absences', { error: DB_ERROR });
    await expect(repo.deleteAbsence('a')).rejects.toMatchObject({ code: '42P01' });
    supabaseMock.queueTable('org_absences', { error: DB_ERROR });
    await expect(repo.getAbsences('o')).rejects.toMatchObject({ code: '42P01' });
  });

  it('0 ligne supprimée n’est jamais un succès : refusée, ou déjà partie', async () => {
    supabaseMock.queueTable('org_absences', { data: [] });
    supabaseMock.queueTable('org_absences', { data: [{ id: 'a' }] });
    await expect(repo.deleteAbsence('a')).rejects.toMatchObject({ code: 'not_allowed' });
    supabaseMock.queueTable('org_absences', { data: [] });
    supabaseMock.queueTable('org_absences', { data: [] });
    await expect(repo.deleteAbsence('a')).rejects.toMatchObject({ code: 'not_found' });
  });
});
