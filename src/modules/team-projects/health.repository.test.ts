// @vitest-environment jsdom
// Santé des projets, non-lus et santé des OKR : le cas « migrations 273 et 274
// pas appliquées », les écritures Supabase, et la démo de bout en bout.
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { supabaseMock } from '@/test/supabase-mock';

vi.mock('@/lib/supabase', async () => {
  const { supabaseMock: mock } = await import('@/test/supabase-mock');
  return { supabase: mock.client };
});

import { ORG_MEMBERS_STORAGE_KEY } from '@/modules/organizations/constants';
import { TEAM_PROJECTS_STORAGE_KEY } from './constants';
import { SupabaseProjectMessagesRepository } from './messages.supabase.repository';
import { LocalStorageProjectMessagesRepository } from './messages.local.repository';
import { LocalStorageTeamProjectsRepository } from './local.repository';
import { SupabaseTeamOKRsRepository } from '@/modules/team-okrs/supabase.repository';
import { LocalStorageTeamOKRsRepository } from '@/modules/team-okrs/local.repository';

const failure = (code: string) => ({ error: { code, message: code } }) as never;
const DEMO_ORG = 'org-demo-1';

beforeEach(() => {
  supabaseMock.reset();
  localStorage.clear();
});

describe('migrations non appliquées', () => {
  it.each(['PGRST202', '42883'])('suivi de lecture absent (%s) : null, jamais zéro', async (code) => {
    supabaseMock.queueRpc('team_project_unread_count', failure(code));
    expect(await new SupabaseProjectMessagesRepository().getUnreadCount('p1')).toBeNull();
  });

  it('une vraie panne remonte, elle ne passe pas pour une fonction absente', async () => {
    supabaseMock.queueRpc('team_project_unread_count', failure('42501'));
    await expect(new SupabaseProjectMessagesRepository().getUnreadCount('p1')).rejects.toBeTruthy();
  });

  it('colonne de santé absente d un OKR : la clé manque, null voudrait dire « non déclarée »', async () => {
    const row = { id: 'o1', org_id: 'org1', title: 'A', created_by: 'u1', created_at: '2026-07-01T10:00:00Z' };
    supabaseMock.queueTable('team_okrs', { data: [row, { ...row, id: 'o2', health: null, health_updated_at: null }] });
    const [before, after] = await new SupabaseTeamOKRsRepository().getAll('org1');
    expect('health' in before).toBe(false);
    expect(after.health).toBeNull();
  });
});

describe('Supabase, migrations appliquées', () => {
  it('déclare la santé d un OKR sans envoyer la date, et refuse le silence de la RLS', async () => {
    const repo = new SupabaseTeamOKRsRepository();
    supabaseMock.queueTable('team_okrs', { data: [{ id: 'o1' }] });
    await repo.setHealth('o1', 'at_risk');
    expect(supabaseMock.argsOf('team_okrs', 'update')).toEqual([{ health: 'at_risk' }]);
    supabaseMock.queueTable('team_okrs', { data: [] });
    await expect(repo.setHealth('o1', 'at_risk')).rejects.toBeTruthy();
  });

  it('marque lu jusqu au message affiché', async () => {
    supabaseMock.queueRpc('mark_team_project_read', { data: null });
    await new SupabaseProjectMessagesRepository().markRead('p1', '2026-12-01T10:00:00Z');
    expect(supabaseMock.client.rpc).toHaveBeenCalledWith('mark_team_project_read', {
      p_project: 'p1', p_upto: '2026-12-01T10:00:00Z',
    });
  });
});

describe('démo', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('la santé et sa note se datent quand elles changent, et seulement alors', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const repo = new LocalStorageTeamProjectsRepository();
    const write = async (input: { health?: 'on_track'; healthNote?: string; name?: string }) => {
      vi.setSystemTime(Date.now() + 60_000);
      await repo.updateProject('tproj-2', input);
      const p = (await repo.getProjects(DEMO_ORG)).find((x) => x.id === 'tproj-2');
      return { note: p?.healthNote, health: p?.health, now: p?.healthUpdatedAt === new Date().toISOString() };
    };
    expect(await write({ health: 'on_track', healthNote: 'Un mot' })).toEqual({ health: 'on_track', note: 'Un mot', now: true });
    expect(await write({ health: 'on_track', healthNote: 'Un mot' })).toMatchObject({ now: false });
    expect(await write({ name: 'Autre nom' })).toEqual({ health: 'on_track', note: 'Un mot', now: false });
    expect(await write({ healthNote: '' })).toEqual({ health: 'on_track', note: null, now: true });
  });

  it('non-lus : rien d antérieur à l arrivée, rien de daté du futur', async () => {
    const repo = new LocalStorageProjectMessagesRepository();
    await new LocalStorageTeamProjectsRepository().updateProject('tproj-1', { name: 'Site' });
    const [first] = await repo.getProjectMessages('tproj-1');
    const [project] = JSON.parse(localStorage.getItem(TEAM_PROJECTS_STORAGE_KEY) ?? '[]') as { orgId: string }[];
    const join = (joinedAt: string) => localStorage.setItem(ORG_MEMBERS_STORAGE_KEY,
      JSON.stringify([{ orgId: project.orgId, userId: 'demo-user', joinedAt }]));
    join('2020-01-01T00:00:00.000Z');
    expect(await repo.getUnreadCount('tproj-1')).toBe(2);
    join(first.createdAt);
    expect(await repo.getUnreadCount('tproj-1')).toBe(1);
    localStorage.setItem('cosmo_team_project_messages', JSON.stringify([
      { ...first, id: 'futur', createdAt: '2099-01-01T00:00:00.000Z' },
    ]));
    expect(await repo.getUnreadCount('tproj-1')).toBe(0);
  });

  it('non-lus : les messages des autres, jusqu à la lecture, sans jamais reculer', async () => {
    const repo = new LocalStorageProjectMessagesRepository();
    const messages = await repo.getProjectMessages('tproj-1');
    expect(await repo.getUnreadCount('tproj-1')).toBe(2);
    await repo.markRead('tproj-1', messages[0].createdAt);
    expect(await repo.getUnreadCount('tproj-1')).toBe(1);
    await repo.markRead('tproj-1', messages[1].createdAt);
    await repo.markRead('tproj-1', messages[0].createdAt);
    await repo.addProjectMessage(DEMO_ORG, 'tproj-1', 'Vu');
    expect(await repo.getUnreadCount('tproj-1')).toBe(0);
  });

  it('la santé d un OKR se déclare et se date', async () => {
    const repo = new LocalStorageTeamOKRsRepository();
    await repo.setHealth('tokr-2', 'off_track');
    const stored = JSON.parse(Object.values({ ...localStorage }).find((v) => v.includes('tokr-2')) ?? '[]') as
      { id: string; health?: string; healthUpdatedAt?: string }[];
    expect(stored.find((o) => o.id === 'tokr-2')).toMatchObject({ health: 'off_track', healthUpdatedAt: expect.any(String) });
  });
});

describe('preuves SQL', () => {
  it.each(['273_team_okr_health', '274_team_project_health_points'])('%s : la preuve joue le texte exact de la migration', (name) => {
    const lf = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trim();
    // Différée, puis déplacée dans `migration/` à l'application.
    let sql: string;
    try { sql = lf(`supabase/migration-differee/${name}.sql`); } catch { sql = lf(`supabase/migration/${name}.sql`); }
    // La preuve se joue dans un bloc `DO` : sans BEGIN ni COMMIT.
    const body = sql.split('\n').filter((l) => l !== 'BEGIN;' && l !== 'COMMIT;').join('\n').trim();
    expect(sql).not.toBe(body);
    expect(lf(`supabase/proofs/${name.slice(0, 3)}.proof.sql`)).toContain(body);
  });
});
