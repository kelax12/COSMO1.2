import { describe, expect, it } from 'vitest';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { absenceOn, coverItems, firstWorkDayAfter, isValidPeriod, nextAbsence, overlaps } from './cover';
import type { OrgAbsence } from './types';

const task = (id: string, deadline: string, extra: Partial<TeamTask> = {}): TeamTask => ({
  id, orgId: 'o', projectId: 'p1', name: id, priority: 3, deadline, assigneeIds: ['a'], createdBy: 'x',
  completed: false, status: 'todo', createdAt: '', updatedAt: '', ...extra,
} as TeamTask);
const project = (id: string, extra: Partial<TeamProject> = {}): TeamProject =>
  ({ id, orgId: 'o', name: id, color: 'blue', createdBy: null, createdAt: '', ...extra });
const absence = (userId: string, startDay: string, endDay: string): OrgAbsence =>
  ({ id: `${userId}${startDay}`, orgId: 'o', userId, startDay, endDay, coverRequestedAt: null });

const base = {
  userId: 'a', today: '2026-12-22', startDay: '2026-12-30', endDay: '2027-01-08',
  projects: [project('p1')], tasks: [] as TeamTask[],
};
const keys = (input: Partial<typeof base> & { previous?: { startDay: string; endDay: string } }) =>
  coverItems({ ...base, ...input }).map((i) => i.key);

describe('coverItems', () => {
  it('prend les bornes incluses et les retards, rien d’autre', () => {
    const tasks = [
      task('avant', '2026-12-29'), task('debut', '2026-12-30'), task('fin', '2027-01-08'),
      task('apres', '2027-01-09'), task('retard', '2026-12-01'), task('sans', ''),
    ];
    expect(keys({ tasks })).toEqual(['task:retard', 'task:debut', 'task:fin']);
  });

  it('écarte les tâches terminées, d’un autre ou d’un projet archivé', () => {
    const tasks = [
      task('finie', '2027-01-02', { completed: true }), task('autre', '2027-01-02', { assigneeIds: ['b'] }),
      task('archive', '2027-01-02', { projectId: 'p2' }),
    ];
    expect(keys({ tasks, projects: [project('p1'), project('p2', { archivedAt: 'x' })] })).toEqual([]);
  });

  it('prend un projet dont la personne est responsable et qui finit dans la période', () => {
    const projects = [
      project('oui', { ownerId: 'a', dueDate: '2027-01-07' }),
      project('tard', { ownerId: 'a', dueDate: '2027-02-01' }),
      project('fini', { ownerId: 'a', dueDate: '2027-01-07', status: 'done' }),
      project('autre', { ownerId: 'b', dueDate: '2027-01-07' }),
    ];
    expect(keys({ projects })).toEqual(['project:oui']);
  });

  it('dates allongées : seuls les nouveaux éléments', () => {
    const tasks = [task('retard', '2026-12-01'), task('ancien', '2027-01-02'), task('nouveau', '2027-01-07')];
    expect(keys({ tasks, previous: { startDay: '2026-12-30', endDay: '2027-01-05' } })).toEqual(['task:nouveau']);
  });
});

describe('jours', () => {
  it('reporte au premier jour ouvré : vendredi 8 → lundi 11', () => {
    expect(firstWorkDayAfter('2027-01-08', [1, 2, 3, 4, 5])).toBe('2027-01-11');
  });

  it('respecte une semaine de travail différente', () => {
    expect(firstWorkDayAfter('2027-01-08', [0, 1, 2, 3, 4])).toBe('2027-01-10');
    expect(firstWorkDayAfter('2027-01-08', [])).toBe('2027-01-09');
  });

  it('ne perd ni ne double un jour aux changements d’heure', () => {
    expect(firstWorkDayAfter('2027-03-27', [0, 1, 2, 3, 4, 5, 6])).toBe('2027-03-28');
    expect(firstWorkDayAfter('2027-03-28', [1, 2, 3, 4, 5])).toBe('2027-03-29');
    expect(firstWorkDayAfter('2027-10-30', [1, 2, 3, 4, 5])).toBe('2027-11-01');
  });

  it('valide une période : un jour, inversée, trop longue', () => {
    expect(isValidPeriod({ startDay: '2027-01-01', endDay: '2027-01-01' })).toBe(true);
    expect(isValidPeriod({ startDay: '2027-01-02', endDay: '2027-01-01' })).toBe(false);
    expect(isValidPeriod({ startDay: '2027-01-01', endDay: '2028-01-02' })).toBe(true);
    expect(isValidPeriod({ startDay: '2027-01-01', endDay: '2028-01-03' })).toBe(false);
    expect(isValidPeriod({ startDay: '', endDay: '2027-01-01' })).toBe(false);
  });

  it('deux absences qui se touchent d’un jour se chevauchent', () => {
    const a = { startDay: '2027-01-01', endDay: '2027-01-05' };
    expect(overlaps(a, { startDay: '2027-01-05', endDay: '2027-01-09' })).toBe(true);
    expect(overlaps(a, { startDay: '2027-01-06', endDay: '2027-01-09' })).toBe(false);
  });

  it('trouve l’absence du jour, et la prochaine', () => {
    const list = [absence('a', '2027-02-01', '2027-02-03'), absence('a', '2026-12-30', '2027-01-08'), absence('a', '2026-01-01', '2026-01-02')];
    expect(absenceOn(list, 'a', '2027-01-08')?.startDay).toBe('2026-12-30');
    expect(absenceOn(list, 'a', '2027-01-09')).toBeUndefined();
    expect(nextAbsence(list, 'a', '2026-12-22')?.startDay).toBe('2026-12-30');
    expect(nextAbsence(list, 'b', '2026-12-22')).toBeUndefined();
  });
});
