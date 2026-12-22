import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabaseMock } from '@/test/supabase-mock';

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabase-mock')).supabaseMock.client,
}));

import { SupabaseTeamLinksRepository } from './supabase.repository';

const repo = new SupabaseTeamLinksRepository();
const T = 'team_attachments';
const row = { id: 'l', org_id: 'o', task_id: 't', project_id: null, author_id: null, title: null, url: 'https://a.fr/', created_at: '2026-12-22' };
const link = { id: 'l', orgId: 'o', taskId: 't', projectId: null, authorId: null, title: null, url: 'https://a.fr/', createdAt: '2026-12-22' };

beforeEach(() => supabaseMock.reset());

describe('SupabaseTeamLinksRepository', () => {
  it('lit un seul élément, du plus ancien au plus récent', async () => {
    supabaseMock.queueTable(T, { data: [row] });
    expect(await repo.getLinks({ kind: 'task', id: 't' })).toEqual([link]);
    expect(supabaseMock.queries[0].calls).toContainEqual({ method: 'eq', args: ['task_id', 't'] });
    supabaseMock.queueTable(T, { data: [] });
    await repo.getLinks({ kind: 'project', id: 'p' });
    expect(supabaseMock.queries[1].calls).toContainEqual({ method: 'eq', args: ['project_id', 'p'] });
  });

  it.each(['42P01', 'PGRST205'])('table absente (%s) : null, et un export vide', async (code) => {
    supabaseMock.queueTable(T, { error: { code, message: 'x' } });
    expect(await repo.getLinks({ kind: 'task', id: 't' })).toBeNull();
    supabaseMock.queueTable(T, { error: { code, message: 'x' } });
    expect(await repo.getMyLinks()).toEqual([]);
  });

  it('une vraie panne n’est jamais « absent »', async () => {
    supabaseMock.queueTable(T, { error: { code: '57014', message: 'x' } });
    await expect(repo.getLinks({ kind: 'task', id: 't' })).rejects.toMatchObject({ code: '57014' });
  });

  it('mes liens : filtre sur soi, la RLS laissant lire ceux des autres', async () => {
    supabaseMock.queueTable(T, { data: [row] });
    expect(await repo.getMyLinks()).toHaveLength(1);
    expect(supabaseMock.queries[0].calls).toContainEqual({ method: 'eq', args: ['author_id', supabaseMock.user?.id] });
  });

  it('ajoute sans envoyer d’auteur ; le plafond garde son code', async () => {
    supabaseMock.queueTable(T, { data: row });
    const input = { orgId: 'o', parent: { kind: 'task', id: 't' }, url: 'https://a.fr/', title: null } as const;
    expect(await repo.addLink(input)).toEqual(link);
    expect(supabaseMock.queries[0].calls).toContainEqual({ method: 'insert', args: [{ org_id: 'o', task_id: 't', url: 'https://a.fr/', title: null }] });
    supabaseMock.queueTable(T, { error: { code: 'P0001', message: 'attachment_limit' } });
    await expect(repo.addLink(input)).rejects.toMatchObject({ code: 'attachment_limit' });
  });

  it('0 ligne retirée n’est jamais un succès : refusé, ou déjà parti', async () => {
    supabaseMock.queueTable(T, { data: [{ id: 'l' }] });
    await repo.removeLink('l');
    supabaseMock.queueTable(T, { data: [] });
    supabaseMock.queueTable(T, { data: [{ id: 'l' }] });
    await expect(repo.removeLink('l')).rejects.toMatchObject({ code: 'not_allowed' });
    supabaseMock.queueTable(T, { data: [] });
    supabaseMock.queueTable(T, { data: [] });
    await expect(repo.removeLink('l')).rejects.toMatchObject({ code: 'not_found' });
  });
});
