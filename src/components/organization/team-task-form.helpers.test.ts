import { describe, it, expect } from 'vitest';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { buildTeamTaskCommon, buildTeamTaskPatch, initialTeamTaskForm, sameSet, teamTaskHasChanges } from './team-task-form.helpers';

const project = (id: string, categoryId: string | null = null) =>
  ({ id, orgId: 'org', name: id, categoryId }) as unknown as TeamProject;

const task = (over: Partial<TeamTask> = {}) =>
  ({
    id: 't1', orgId: 'org', projectId: 'p1', name: 'Tâche', description: 'desc', priority: 2,
    deadline: '2026-12-01', startDate: '2026-11-20', estimatedTime: 30, assigneeIds: ['u1'],
    status: 'todo', categoryId: 'c1', validatorId: null, ...over,
  }) as unknown as TeamTask;

describe('initialTeamTaskForm', () => {
  const projects = [project('p1', 'cat-1'), project('p2', 'cat-2')];

  it('édition : reprend la tâche, champs absents vidés', () => {
    const f = initialTeamTaskForm({ task: task({ description: undefined, estimatedTime: undefined }), projects });
    expect(f).toMatchObject({ status: 'todo', name: 'Tâche', description: '', priority: 2, estimatedTime: '', projectId: 'p1', categoryId: 'c1' });
  });

  it('édition : une tâche sans catégorie ne prend pas celle du projet', () => {
    expect(initialTeamTaskForm({ task: task({ categoryId: undefined }), projects }).categoryId).toBeNull();
  });

  it('création : aucun projet deviné, ni catégorie, ni priorité', () => {
    expect(initialTeamTaskForm({ projects })).toMatchObject({
      status: 'in_progress', priority: null, projectId: '', categoryId: null, assigneeIds: [],
    });
  });

  it('création : projet, statut et assignés présélectionnés', () => {
    expect(initialTeamTaskForm({ projects, defaultProjectId: 'p2', defaultStatus: 'done', defaultAssigneeIds: ['u9'] }))
      .toMatchObject({ status: 'done', projectId: 'p2', categoryId: 'cat-2', assigneeIds: ['u9'] });
  });
});

describe('teamTaskHasChanges', () => {
  const ref = task();
  const form = initialTeamTaskForm({ task: ref, projects: [] });
  const lists = { listIds: [], baseListIds: [] };

  it('rien de touché : pas de changement', () => {
    expect(teamTaskHasChanges(form, ref, lists)).toBe(false);
  });

  it('un champ, les assignés (ensemble), ou les listes connues : changement', () => {
    expect(teamTaskHasChanges({ ...form, name: 'Autre' }, ref, lists)).toBe(true);
    expect(teamTaskHasChanges({ ...form, estimatedTime: '45' }, ref, lists)).toBe(true);
    expect(teamTaskHasChanges({ ...form, assigneeIds: ['u2'] }, ref, lists)).toBe(true);
    expect(teamTaskHasChanges(form, ref, { listIds: ['l1'], baseListIds: [] })).toBe(true);
  });

  it('listes pas encore lues : ignorées ; durée vide = 0', () => {
    expect(teamTaskHasChanges(form, ref, { listIds: ['l1'], baseListIds: null })).toBe(false);
    const sansDuree = task({ estimatedTime: undefined });
    expect(teamTaskHasChanges({ ...initialTeamTaskForm({ task: sansDuree, projects: [] }), estimatedTime: '  ' }, sansDuree, lists)).toBe(false);
  });
});

describe('buildTeamTaskCommon', () => {
  const base = initialTeamTaskForm({ task: task(), projects: [] });

  it('nom et description rognés, durée en nombre', () => {
    expect(buildTeamTaskCommon({ ...base, name: '  A  ', description: ' d ', estimatedTime: '15' }))
      .toMatchObject({ name: 'A', description: 'd', estimatedTime: 15, priority: 2 });
  });

  it('priorité et durée vides non envoyées', () => {
    const out = buildTeamTaskCommon({ ...base, priority: null, estimatedTime: '' });
    expect(out).not.toHaveProperty('priority');
    expect(out).not.toHaveProperty('estimatedTime');
    expect(buildTeamTaskCommon({ ...base, estimatedTime: 'abc' })).not.toHaveProperty('estimatedTime');
  });

  it('début ramené à l échéance quand elle passe avant', () => {
    expect(buildTeamTaskCommon({ ...base, startDate: '2026-12-10', deadline: '2026-12-01' }).startDate).toBe('2026-12-01');
    expect(buildTeamTaskCommon({ ...base, startDate: '2026-11-10', deadline: '2026-12-01' }).startDate).toBe('2026-11-10');
    expect(buildTeamTaskCommon({ ...base, startDate: '2026-12-10', deadline: '' }).startDate).toBe('2026-12-10');
  });
});

describe('buildTeamTaskPatch', () => {
  const opened = initialTeamTaskForm({ task: task(), projects: [] });

  it('n envoie que ce qui a changé depuis l ouverture', () => {
    expect(buildTeamTaskPatch({ ...opened, name: 'Autre' }, opened)).toEqual({ name: 'Autre' });
    expect(buildTeamTaskPatch({ ...opened, projectId: 'p2', assigneeIds: ['u2'] }, opened)).toEqual({ projectId: 'p2', assignees: { add: ['u2'], remove: opened.assigneeIds } });
    expect(buildTeamTaskPatch(opened, opened)).toEqual({});
  });

  it('une durée vidée s efface', () => {
    expect(buildTeamTaskPatch({ ...opened, estimatedTime: '' }, opened)).toEqual({ estimatedTime: null });
    expect(buildTeamTaskPatch({ ...opened, estimatedTime: '45' }, opened)).toEqual({ estimatedTime: 45 });
  });

  it('une échéance avancée avant le début ramène aussi le début', () => {
    expect(buildTeamTaskPatch({ ...opened, deadline: '2026-11-10' }, opened)).toEqual({ deadline: '2026-11-10', startDate: '2026-11-10' });
  });
});

describe('sameSet', () => {
  it('compare sans l ordre', () => {
    expect(sameSet(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameSet(['a'], ['a', 'b'])).toBe(false);
  });
});
