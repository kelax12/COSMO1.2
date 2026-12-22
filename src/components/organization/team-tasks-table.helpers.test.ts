// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import type { TeamTask } from '@/modules/team-projects';
import {
  groupTasks, flattenGroups, marginRows, buildTasksCsv, readTaskColumns, writeTaskColumns, DEFAULT_TASK_COLUMNS, UNASSIGNED_GROUP,
} from './team-tasks-table.helpers';
import { deadlineGroupOf } from './task-filters';
import { todayKeyInTz } from '@/lib/timezone';

const task = (id: string, over: Partial<TeamTask> = {}): TeamTask => ({
  id, orgId: 'o', projectId: 'p1', name: id, priority: 3, assigneeIds: [], createdBy: 'u',
  completed: false, status: 'todo', createdAt: '2026-09-01T10:00:00Z', updatedAt: '2026-09-01T10:00:00Z', ...over,
});

describe('groupTasks', () => {
  it('par assigné, une tâche à deux personnes figure sous chacune, « personne » en dernier', () => {
    const groups = groupTasks([task('a', { assigneeIds: ['u2', 'u1'] }), task('b')], 'assignee', (k) => ({ u1: 'Alice', u2: 'Bob' }[k] ?? k));
    expect(groups.map((g) => g.key)).toEqual(['u1', 'u2', UNASSIGNED_GROUP]);
    expect(groups[0].tasks.map((t) => t.id)).toEqual(['a']);
    expect(groups[1].tasks.map((t) => t.id)).toEqual(['a']);
  });

  it('par statut, l ordre est celui du flux, et l ordre interne du tri est conservé', () => {
    const groups = groupTasks([task('x', { status: 'done' }), task('y'), task('z')], 'status');
    expect(groups.map((g) => g.key)).toEqual(['todo', 'done']);
    expect(groups[0].tasks.map((t) => t.id)).toEqual(['y', 'z']);
  });

  it('flattenGroups : clé unique par ligne, un groupe replié ne montre que son en-tête', () => {
    const groups = groupTasks([task('a', { assigneeIds: ['u1', 'u2'] })], 'assignee');
    const lines = flattenGroups(groups, true, new Set(['u2']));
    expect(lines.map((l) => l.key)).toEqual(['u1', 'u1:a', 'u2']);
    expect(new Set(lines.map((l) => l.key)).size).toBe(lines.length);
  });
});

describe('groupTasks, par échéance', () => {
  it('range en retard, puis jour par jour, puis sans date', () => {
    const groups = groupTasks([
      task('later', { deadline: '2026-09-20' }),
      task('overdue', { deadline: '2026-09-01' }),
      task('none', { deadline: '' }),
      task('week', { deadline: '2026-09-14' }),
      task('today', { deadline: '2026-09-10' }),
    ], 'deadline', undefined, '2026-09-10');
    expect(groups.map((g) => g.key)).toEqual(['overdue', '2026-09-10', '2026-09-14', '2026-09-20', 'noDue']);
    expect(groups[1].tasks.map((t) => t.id)).toEqual(['today']);
  });

  it('sens décroissant : les jours s inversent, sans date reste en dernier', () => {
    const groups = groupTasks([task('a', { deadline: '2026-09-12' }), task('n', { deadline: '' }), task('b', { deadline: '2026-09-14' })], 'deadline', undefined, '2026-09-10', true);
    expect(groups.map((g) => g.key)).toEqual(['2026-09-14', '2026-09-12', 'noDue']);
  });

  it('marginRows : le titre va sur la première tâche, un groupe replié garde sa ligne', () => {
    const groups = groupTasks([task('a', { deadline: '2026-09-12' }), task('b', { deadline: '2026-09-12' }), task('n', { deadline: '' })], 'deadline', undefined, '2026-09-10');
    const rows = marginRows(flattenGroups(groups, true, new Set(['noDue'])));
    expect(rows.map((r) => r.kind)).toEqual(['task', 'task', 'gap', 'group']);
    expect(rows[0]).toMatchObject({ lead: { key: '2026-09-12', count: 2 }, first: true, last: false });
    expect(rows[1]).toMatchObject({ lead: undefined, first: false, last: true });
  });

  it('bornes : hier en retard, aujourd hui et après, le jour lui-même', () => {
    const at = (d: string) => deadlineGroupOf(d, '2026-12-28');
    expect(at('2026-12-27')).toBe('overdue');
    expect(at('2026-12-28')).toBe('2026-12-28');
    expect(at('2027-01-03')).toBe('2027-01-03'); // année suivante
    expect(deadlineGroupOf(undefined, '2026-12-28')).toBe('noDue');
    expect(deadlineGroupOf('', '2026-12-28')).toBe('noDue');
  });

  it('le changement d heure ne décale aucune borne', () => {
    expect(deadlineGroupOf('2026-04-03', '2026-03-28')).toBe('2026-04-03');
    expect(deadlineGroupOf('2026-04-04', '2026-03-28')).toBe('2026-04-04');
  });

  it('le jour se lit dans le fuseau de la personne, pas dans celui de la machine', () => {
    const now = new Date('2026-09-10T23:30:00Z');
    const east = todayKeyInTz({ mode: 'manual', offsetHours: 14 }, now);
    const west = todayKeyInTz({ mode: 'manual', offsetHours: -12 }, now);
    expect(deadlineGroupOf('2026-09-10', east)).toBe('overdue');
    expect(deadlineGroupOf('2026-09-10', west)).toBe('2026-09-10');
  });

  it('nom et durée restent une liste plate, comme l ancien « none »', () => {
    expect(groupTasks([task('a'), task('b')], 'name').map((g) => g.key)).toEqual(['all']);
    expect(groupTasks([task('a'), task('b')], 'estimatedTime').map((g) => g.key)).toEqual(['all']);
  });
});

describe('colonnes, préférence locale', () => {
  beforeEach(() => localStorage.clear());
  it('une valeur corrompue rend les colonnes par défaut, une valeur inconnue est ignorée', () => {
    localStorage.setItem('cosmo_org_task_columns_o', '{pas du json');
    expect(readTaskColumns('o')).toEqual([...DEFAULT_TASK_COLUMNS]);
    localStorage.setItem('cosmo_org_task_columns_o', JSON.stringify(['category', 'hack', 'category', 'project']));
    expect(readTaskColumns('o')).toEqual(['project', 'category']);
  });
  it('relit ce qu elle écrit, dans l ordre canonique', () => {
    writeTaskColumns('o', ['deadline', 'assignees']);
    expect(readTaskColumns('o')).toEqual(['assignees', 'deadline']);
  });
});

describe('buildTasksCsv', () => {
  it('exporte ce que le tableau montre, sans identifiant interne', () => {
    const { headers, rows } = buildTasksCsv([task('Devis', { assigneeIds: ['u1'], deadline: '2026-09-30', priority: 1, estimatedTime: 45 })], {
      headers: { name: 'N', project: 'P', status: 'S', priority: 'Pr', deadline: 'E', duration: 'Du', assignees: 'A', category: 'C', createdAt: 'Cr' },
      statusOf: () => 'À faire', projectOf: () => 'Site', personOf: () => 'Alice', categoryOf: () => '',
    });
    expect(headers).toHaveLength(9);
    expect(rows[0]).toEqual(['Devis', 'Site', 'À faire', 'P1', '2026-09-30', '45', 'Alice', '', '2026-09-01']);
    expect(rows[0].join('|')).not.toContain('p1');
  });
});
