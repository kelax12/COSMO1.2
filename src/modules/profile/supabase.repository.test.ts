// Repository profil (mig. 269) : la lecture passe par `get_profile` seule, les
// écritures par la ligne `profiles` du propriétaire ou la colonne `visibility`.
// Ce que ces tests verrouillent : les arguments envoyés, la whitelist, et la
// traduction des erreurs (pseudo pris, habitude sans niveau propre).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { supabaseMock } from '@/test/supabase-mock';

vi.mock('@/lib/supabase', async () => {
  const { supabaseMock: mock } = await import('@/test/supabase-mock');
  return { supabase: mock.client };
});

import { SupabaseProfileRepository } from './supabase.repository';

const updateUser = vi.fn(async (_attrs: unknown) => ({ data: {}, error: null as unknown }));
Object.assign(supabaseMock.client.auth, { updateUser });

const repo = new SupabaseProfileRepository();
const ME = '11111111-1111-4111-8111-111111111111';

beforeEach(() => {
  supabaseMock.reset();
  updateUser.mockClear();
  updateUser.mockResolvedValue({ data: {}, error: null });
});

describe('getProfile', () => {
  it('par pseudo ou par id, avec le jour local du lecteur', async () => {
    supabaseMock.queueRpc('get_profile', { data: { id: 'u1', username: 'elodie' } });
    const p = await repo.getProfile({ username: 'elodie' });
    expect(p?.username).toBe('elodie');
    supabaseMock.queueRpc('get_profile', { data: null });
    expect(await repo.getProfile({ userId: 'u2' })).toBeNull();
    const [a, b] = supabaseMock.rpcCalls.map((c) => c.args as Record<string, unknown>);
    expect(a).toMatchObject({ p_username: 'elodie' });
    expect(b).toMatchObject({ p_user: 'u2' });
    expect(a.p_today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('une erreur de la RPC est relevée', async () => {
    supabaseMock.queueRpc('get_profile', { error: { message: 'boom', code: 'XX000' } });
    await expect(repo.getProfile({ username: 'x' })).rejects.toBeTruthy();
  });
});

describe('updateMyProfile', () => {
  it('ne fait rien sans champ', async () => {
    await repo.updateMyProfile({});
    expect(supabaseMock.queries).toEqual([]);
  });

  it('normalise le pseudo, écrit le nom dans le compte ET le profil', async () => {
    await repo.updateMyProfile({ username: '@Elodie', publicProfile: true, displayName: '  Élodie  ' });
    expect(updateUser).toHaveBeenCalledWith({ data: { name: 'Élodie' } });
    expect(supabaseMock.argsOf('profiles', 'update')).toEqual([{ username: 'elodie', public_profile: true, display_name: 'Élodie' }]);
    expect(supabaseMock.argsOf('profiles', 'eq')).toEqual(['id', ME]);
  });

  it('refuse un nom vide, relève une erreur du compte', async () => {
    await expect(repo.updateMyProfile({ displayName: '   ' })).rejects.toMatchObject({ code: 'invalid_input' });
    updateUser.mockResolvedValueOnce({ data: {}, error: { message: 'auth down' } });
    await expect(repo.updateMyProfile({ displayName: 'Ana' })).rejects.toBeTruthy();
    expect(supabaseMock.queries).toEqual([]);
  });

  it('pseudo déjà pris : username_taken ; autre erreur : normalisée', async () => {
    supabaseMock.queueTable('profiles', { error: { code: '23505', message: 'duplicate key profiles_username_key' } });
    await expect(repo.updateMyProfile({ username: 'pris' })).rejects.toMatchObject({ code: 'username_taken' });
    supabaseMock.queueTable('profiles', { error: { code: '42501', message: 'denied' } });
    await expect(repo.updateMyProfile({ publicProfile: false })).rejects.not.toMatchObject({ code: 'username_taken' });
  });
});

describe('setPreferences', () => {
  it('whitelist : rien à écrire, rien n’est envoyé', async () => {
    await repo.setPreferences({});
    expect(supabaseMock.queries).toEqual([]);
  });

  it('écrit les colonnes du propriétaire, relève une erreur', async () => {
    await repo.setPreferences({ worktimeVisibility: 'public' });
    expect(supabaseMock.argsOf('profiles', 'update')).toEqual([{ worktime_visibility: 'public' }]);
    supabaseMock.queueTable('profiles', { error: { message: 'x' } });
    await expect(repo.setPreferences({ statsKrVisibility: 'friends' })).rejects.toBeTruthy();
  });
});

describe('setItemVisibility', () => {
  it.each([
    ['habit', 'habits', 'public'],
    ['okr', 'okrs', null],
    ['task', 'tasks', 'friends'],
    ['category', 'categories', 'private'],
  ] as const)('%s → table %s', async (kind, table, visibility) => {
    await repo.setItemVisibility({ kind, id: 'i1', visibility });
    expect(supabaseMock.argsOf(table, 'update')).toEqual([{ visibility }]);
    expect(supabaseMock.argsOf(table, 'eq')).toEqual(['id', 'i1']);
  });

  it('une habitude n’hérite pas : null refusé ; erreur relevée', async () => {
    await expect(repo.setItemVisibility({ kind: 'habit', id: 'h', visibility: null })).rejects.toMatchObject({ code: 'invalid_input' });
    supabaseMock.queueTable('tasks', { error: { message: 'visibility_owner_only' } });
    await expect(repo.setItemVisibility({ kind: 'task', id: 't', visibility: 'public' })).rejects.toBeTruthy();
  });
});

describe('RPC de service', () => {
  it('suggestUsername : chaîne ou null, erreur relevée', async () => {
    supabaseMock.queueRpc('suggest_my_username', { data: 'elodie_martin' });
    expect(await repo.suggestUsername()).toBe('elodie_martin');
    supabaseMock.queueRpc('suggest_my_username', { data: 42 });
    expect(await repo.suggestUsername()).toBeNull();
    supabaseMock.queueRpc('suggest_my_username', { error: { message: 'x' } });
    await expect(repo.suggestUsername()).rejects.toBeTruthy();
  });

  it('demande d’ami et signalement : pseudo normalisé, erreur relevée', async () => {
    await repo.sendFriendRequestByUsername('@Lucas');
    await repo.reportProfile('@Spam_Bot', 'spam');
    expect(supabaseMock.rpcCalls).toEqual([
      { fn: 'send_friend_request_by_username', args: { p_username: 'lucas' } },
      { fn: 'report_profile', args: { p_username: 'spam_bot', p_reason: 'spam' } },
    ]);
    supabaseMock.queueRpc('send_friend_request_by_username', { error: { message: 'x' } });
    await expect(repo.sendFriendRequestByUsername('a')).rejects.toBeTruthy();
    supabaseMock.queueRpc('report_profile', { error: { message: 'x' } });
    await expect(repo.reportProfile('a', 'other')).rejects.toBeTruthy();
  });
});
