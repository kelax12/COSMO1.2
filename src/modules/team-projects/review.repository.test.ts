// @vitest-environment jsdom
// Décision du validateur désigné (mig. 282) : cas « migration pas appliquée »,
// appel Supabase, règles de la démo, et texte de la preuve.
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { supabaseMock } from '@/test/supabase-mock';

vi.mock('@/lib/supabase', async () => {
  const { supabaseMock: mock } = await import('@/test/supabase-mock');
  return { supabase: mock.client };
});

import { SupabaseTeamProjectsRepository } from './supabase.repository';
import { LocalStorageTeamProjectsRepository } from './local.repository';
import { DEMO_USER_ID, TEAM_TASK_ACTIVITY_STORAGE_KEY } from './constants';
import type { TeamTask, TeamTaskActivity } from './types';

const failure = (code: string, message = code) => ({ error: { code, message } }) as never;
const DEMO_ORG = 'org-demo-1';

beforeEach(() => {
  supabaseMock.reset();
  localStorage.clear();
});

describe('Supabase', () => {
  const repo = new SupabaseTeamProjectsRepository();

  it.each(['PGRST202', '42883'])('fonction absente (%s) : pas de droit, pas d erreur', async (code) => {
    supabaseMock.queueRpc('decide_team_task_review', failure(code));
    expect(await repo.canDecideAsValidator()).toBe(false);
  });

  it('fonction présente : la sonde ne désigne aucune tâche', async () => {
    supabaseMock.queueRpc('decide_team_task_review', { data: false });
    expect(await repo.canDecideAsValidator()).toBe(true);
    expect(supabaseMock.rpcCalls).toEqual([{ fn: 'decide_team_task_review', args: { p_task: null, p_accept: null } }]);
  });

  it('une vraie panne remonte', async () => {
    supabaseMock.queueRpc('decide_team_task_review', failure('42501'));
    await expect(repo.canDecideAsValidator()).rejects.toBeTruthy();
  });

  it.each([true, false])('décide (%s) par la RPC, jamais par la table', async (accept) => {
    supabaseMock.queueRpc('decide_team_task_review', { data: true });
    await repo.decideTaskReview('t1', accept);
    expect(supabaseMock.rpcCalls).toEqual([{ fn: 'decide_team_task_review', args: { p_task: 't1', p_accept: accept } }]);
    expect(supabaseMock.queries).toHaveLength(0);
  });

  it('un refus garde sa raison', async () => {
    supabaseMock.queueRpc('decide_team_task_review', failure('P0001', 'review_not_pending'));
    await expect(repo.decideTaskReview('t1', true)).rejects.toMatchObject({ code: 'review_not_pending' });
  });
});

describe('démo', () => {
  const repo = new LocalStorageTeamProjectsRepository();
  const pending = async (over: Partial<TeamTask> = {}) => {
    const [task] = await repo.getTasks(DEMO_ORG, { validatorId: DEMO_USER_ID, status: 'review' });
    const { status, validatorId } = over;
    if (status || validatorId) await repo.updateTask(task.id, { status, validatorId });
    return (await repo.getTasks(DEMO_ORG)).find((t) => t.id === task.id)!;
  };
  const reread = async (id: string) => (await repo.getTasks(DEMO_ORG)).find((t) => t.id === id)!;

  it.each([[true, 'done'], [false, 'in_progress']] as const)('décision %s : seuls statut et complétion changent, au nom du validateur', async (accept, status) => {
    const before = await pending();
    await repo.decideTaskReview(before.id, accept);
    const after = await reread(before.id);
    expect(after).toEqual({
      ...before, status, completed: accept, completedAt: accept ? expect.any(String) : null, updatedAt: expect.any(String),
    });
    const log = JSON.parse(localStorage.getItem(TEAM_TASK_ACTIVITY_STORAGE_KEY)!) as TeamTaskActivity[];
    expect(log[log.length - 1]).toMatchObject({ taskId: before.id, actorId: DEMO_USER_ID, field: 'status', oldValue: 'review', newValue: status });
  });

  it('refuse à un autre que le validateur', async () => {
    const task = await pending({ validatorId: 'quelqu-un' });
    await expect(repo.decideTaskReview(task.id, true)).rejects.toMatchObject({ code: 'forbidden' });
    expect(await reread(task.id)).toEqual(task);
  });

  it('refuse une tâche qui n attend pas de validation, puis une tâche supprimée', async () => {
    const task = await pending({ status: 'in_progress' });
    await expect(repo.decideTaskReview(task.id, true)).rejects.toMatchObject({ code: 'review_not_pending' });
    await repo.updateTask(task.id, { status: 'review' });
    await repo.deleteTask(task.id);
    await expect(repo.decideTaskReview(task.id, true)).rejects.toMatchObject({ code: 'not_found' });
  });
});

it('la preuve 282 joue le texte exact de la migration', () => {
  const lf = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trim();
  const name = '282_decide_team_task_review.sql';
  // Différée, puis déplacée dans `migration/` à l'application.
  let sql: string;
  try { sql = lf(`supabase/migration-differee/${name}`); } catch { sql = lf(`supabase/migration/${name}`); }
  expect(lf('supabase/proofs/282.proof.sql')).toContain(sql);
});
