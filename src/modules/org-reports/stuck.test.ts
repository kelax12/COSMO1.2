import { describe, expect, it } from 'vitest';
import type { TeamTask, TeamTaskActivity } from '@/modules/team-projects';
import {
  blockedTasks,
  idleTasks,
  lateness,
  median,
  openTasksInScope,
  pendingValidations,
  statusSince,
  type Journal,
} from './stuck';
import type { ReportTask } from './types';

const task = (id: string, over: Partial<TeamTask> = {}): TeamTask => ({
  id, orgId: 'o', projectId: 'p1', name: id, priority: 3, assigneeIds: [], createdBy: null,
  completed: false, status: 'todo', createdAt: '2026-10-01T10:00:00Z', updatedAt: '2026-12-20T10:00:00Z',
  ...over,
});
const done = (id: string, at: string): ReportTask => ({
  id, name: id, projectId: 'p1', projectName: null, projectColor: null, byId: null, byName: null, at,
});
const change = (taskId: string, newValue: string, createdAt: string): TeamTaskActivity => ({
  id: `${taskId}-${createdAt}`, taskId, orgId: 'o', actorId: null, field: 'status', oldValue: null, newValue, createdAt,
});
const journal = (entries: TeamTaskActivity[], over: Partial<Journal> = {}): Journal => ({
  entries, since: '2026-06-01T00:00:00Z', complete: true, ...over,
});

describe('médiane', () => {
  it('pair, impair, vide', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('retard des tâches terminées', () => {
  it('ne médiane que les tâches en retard et ignore celles sans échéance', () => {
    const tasks = [
      task('a', { deadline: '2026-12-10' }),
      task('b', { deadline: '2026-12-10' }),
      task('c', { deadline: '2026-12-10' }),
      task('d'),
    ];
    const rows = [
      done('a', '2026-12-12T12:00:00'),
      done('b', '2026-12-16T12:00:00'),
      done('c', '2026-12-09T12:00:00'),
      done('d', '2026-12-12T12:00:00'),
    ];
    expect(lateness(rows, tasks)).toEqual({ dated: 3, late: 2, median: 4 });
  });

  it('se tait dès qu’une tâche terminée n’est pas lisible', () => {
    expect(lateness([done('a', '2026-12-12T12:00:00'), done('z', '2026-12-12T12:00:00')], [task('a')])).toBeNull();
  });

  it('prend le jour de complétion dans le fuseau de la personne', () => {
    const tz = process.env.TZ;
    const tasks = [task('a', { deadline: '2026-12-21' })];
    const rows = [done('a', '2026-12-21T23:30:00Z')];
    try {
      process.env.TZ = 'Europe/Paris';
      expect(lateness(rows, tasks)?.late).toBe(1);
      process.env.TZ = 'America/Montreal';
      expect(lateness(rows, tasks)?.late).toBe(0);
    } finally {
      process.env.TZ = tz;
    }
  });
});

describe('périmètre des tâches ouvertes', () => {
  const src = {
    projects: [
      { id: 'p1', orgId: 'o', name: 'A', color: 'blue', createdBy: null, createdAt: '', teamId: 'team' },
      { id: 'p2', orgId: 'o', name: 'B', color: 'blue', createdBy: null, createdAt: '' },
      { id: 'old', orgId: 'o', name: 'C', color: 'blue', createdBy: null, createdAt: '', archivedAt: '2026-01-01' },
    ],
    projectTeams: [],
    teamMembers: [{ teamId: 'team', userId: 'u', orgId: 'o', isLead: false }] as never,
  };
  const tasks = [
    task('a'),
    task('b', { projectId: 'p2' }),
    task('c', { projectId: 'p2', assigneeIds: ['u'] }),
    task('d', { projectId: 'old' }),
    task('e', { completed: true }),
  ];

  it('entreprise : tout l’ouvert, hors projets archivés', () => {
    expect(openTasksInScope(tasks, { kind: 'org' }, src).map((t) => t.id)).toEqual(['a', 'b', 'c']);
  });

  it('équipe : ses projets et ce qui est confié à ses membres', () => {
    expect(openTasksInScope(tasks, { kind: 'team', teamId: 'team' }, src).map((t) => t.id)).toEqual(['a', 'c']);
  });
});

describe('depuis quand', () => {
  it('prend le dernier passage au statut, et se tait si le journal dit autre chose', () => {
    const entries = [change('a', 'blocked', '2026-12-01T10:00:00Z'), change('a', 'blocked', '2026-12-18T10:00:00Z')];
    expect(statusSince(task('a'), 'blocked', journal(entries))).toBe('2026-12-18T10:00:00Z');
    expect(statusSince(task('a'), 'review', journal(entries))).toBeNull();
  });

  it('sans entrée : la création, seulement si le journal la couvre en entier', () => {
    const t = task('a');
    expect(statusSince(t, 'blocked', journal([]))).toBe(t.createdAt);
    expect(statusSince(t, 'blocked', journal([], { complete: false }))).toBeNull();
    expect(statusSince(t, 'blocked', journal([], { since: '2026-11-01T00:00:00Z' }))).toBeNull();
  });

  it('classe les blocages du plus ancien au plus récent, inconnus à la fin', () => {
    const open = [
      task('récent', { status: 'blocked' }),
      task('inconnu', { status: 'blocked', createdAt: '2025-01-01T00:00:00Z' }),
      task('ancien', { status: 'blocked' }),
    ];
    const entries = [change('récent', 'blocked', '2026-12-21T12:00:00'), change('ancien', 'blocked', '2026-12-12T12:00:00')];
    expect(blockedTasks(open, journal(entries), '2026-12-22').map((i) => [i.id, i.days])).toEqual([
      ['ancien', 10], ['récent', 1], ['inconnu', null],
    ]);
  });

  it('une tâche en revue sans validateur n’est pas une validation en attente', () => {
    const open = [task('a', { status: 'review' }), task('b', { status: 'review', validatorId: 'u' })];
    expect(pendingValidations(open, journal([]), '2026-12-22').map((i) => i.id)).toEqual(['b']);
  });
});

describe('sans mouvement', () => {
  it('à partir de 14 jours, et jamais une tâche pas encore commencée', () => {
    const open = [
      task('treize', { updatedAt: '2026-12-09T12:00:00' }),
      task('quatorze', { updatedAt: '2026-12-08T12:00:00' }),
      task('future', { updatedAt: '2026-11-01T12:00:00', startDate: '2027-01-05' }),
    ];
    expect(idleTasks(open, '2026-12-22').map((i) => i.id)).toEqual(['quatorze']);
  });
});
