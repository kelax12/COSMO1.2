// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { TIMEZONE_PREF_KEY } from '@/lib/timezone';

const task = (over: Partial<TeamTask>): TeamTask => ({
  id: 't1', orgId: 'o1', projectId: 'p1', name: 'Tache', priority: 3, deadline: '2026-12-22',
  assigneeIds: ['u1'], createdBy: 'u1', completed: false, status: 'todo',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', ...over,
});
const projects = [
  { id: 'p1' }, { id: 'old', archivedAt: '2026-01-01T00:00:00Z' },
] as TeamProject[];

/** Le fuseau choisi est lu au chargement du module : on le pose avant d'importer. */
const loadAt = async (offsetHours: number) => {
  vi.resetModules();
  localStorage.setItem(TIMEZONE_PREF_KEY, JSON.stringify({ mode: 'manual', offsetHours }));
  return {
    ...(await import('./member-directory.overdue')),
    ...(await import('./team-projects.helpers')),
  };
};

afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

describe('retard autour de minuit, dans le fuseau de la personne', () => {
  // 22 h 30 UTC le 22 : déjà le 23 à UTC+2, encore le 22 à UTC-2.
  const instant = new Date('2026-12-22T22:30:00Z');

  it('UTC+2 : due le 22, elle est en retard', async () => {
    const { filterByStatus } = await loadAt(2);
    vi.useFakeTimers();
    vi.setSystemTime(instant);
    expect(filterByStatus([task({})], 'overdue')).toHaveLength(1);
  });

  it('UTC-2 : due le 22, elle ne l’est pas encore', async () => {
    const { filterByStatus } = await loadAt(-2);
    vi.useFakeTimers();
    vi.setSystemTime(instant);
    expect(filterByStatus([task({})], 'overdue')).toHaveLength(0);
  });
});

describe('overdueByAssignee', () => {
  it('écarte les projets archivés, comme la liste ouverte au clic', async () => {
    const { overdueByAssignee } = await loadAt(0);
    const late = overdueByAssignee([
      task({ id: 'a', deadline: '2020-01-01' }),
      task({ id: 'b', deadline: '2020-01-01', projectId: 'old' }),
      task({ id: 'c', deadline: '2020-01-01', completed: true }),
    ], projects);
    expect(late.get('u1')).toBe(1);
  });
});
