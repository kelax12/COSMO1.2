import { describe, it, expect, vi } from 'vitest';
import type { TeamTask } from '@/modules/team-projects';
import { runTaskBulk, deadlinePatch } from './team-tasks-bulk.helpers';

const task = (id: string, over: Partial<TeamTask> = {}): TeamTask => ({
  id, orgId: 'o', projectId: 'p1', name: id, priority: 3, assigneeIds: [], createdBy: 'u',
  completed: false, status: 'todo', createdAt: '2026-09-01T10:00:00Z', updatedAt: '2026-09-01T10:00:00Z', ...over,
});

describe('runTaskBulk', () => {
  it('rend les réussites et les échecs un par un, sans s arrêter au premier refus', async () => {
    const apply = vi.fn(async (t: TeamTask) => { if (t.id !== 'b') return; throw new Error('RLS'); });
    const { done, failed } = await runTaskBulk([task('a'), task('b'), task('c')], () => ({ priority: 1 }), apply);
    expect(apply).toHaveBeenCalledTimes(3);
    expect(done.map((t) => t.id)).toEqual(['a', 'c']);
    expect(failed.map((t) => t.id)).toEqual(['b']);
  });

  it('une tâche que le geste ne change pas n est ni écrite ni comptée', async () => {
    const apply = vi.fn(async () => undefined);
    const outcome = await runTaskBulk([task('a', { priority: 1 }), task('b')], (t) => (t.priority === 1 ? null : { priority: 1 }), apply);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(outcome.done.map((t) => t.id)).toEqual(['b']);
    expect(outcome.failed).toEqual([]);
  });

  it('une exception synchrone compte comme un échec', async () => {
    const outcome = await runTaskBulk([task('a')], () => 1, () => { throw new Error('x'); });
    expect(outcome.failed).toHaveLength(1);
  });
});

describe('deadlinePatch', () => {
  it('ramène le début à l échéance quand il la dépasse, sinon ne touche qu à l échéance', () => {
    expect(deadlinePatch(task('a', { startDate: '2026-09-20' }), '2026-09-10')).toEqual({ deadline: '2026-09-10', startDate: '2026-09-10' });
    expect(deadlinePatch(task('a', { startDate: '2026-09-01' }), '2026-09-10')).toEqual({ deadline: '2026-09-10' });
    expect(deadlinePatch(task('a', { deadline: '2026-09-10' }), '')).toEqual({ deadline: '' });
    expect(deadlinePatch(task('a', { deadline: '2026-09-10' }), '2026-09-10')).toBeNull();
    expect(deadlinePatch(task('a'), '')).toBeNull();
  });
});
