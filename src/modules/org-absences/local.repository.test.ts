// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStorageOrgTeamsRepository } from '@/modules/org-teams/local.repository';
import { addDaysToKey, todayKeyInTz } from '@/lib/timezone';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { DEMO_ORG_ID } from '@/modules/team-projects/local.seed';
import { LocalStorageOrgAbsencesRepository } from './local.repository';

const repo = new LocalStorageOrgAbsencesRepository();
const work = new LocalStorageTeamProjectsRepository();
const JEAN = 'friend-2';
const DUE = '2032-01-07';
const input = { userId: JEAN, startDay: '2032-01-05', endDay: '2032-01-09', requestCover: false };

beforeEach(() => localStorage.clear());

describe('LocalStorageOrgAbsencesRepository', () => {
  it('sème une absence à venir et une demande en attente', async () => {
    const absences = await repo.getAbsences(DEMO_ORG_ID);
    expect(absences.map((a) => !!a.coverRequestedAt)).toEqual([true, false]);
    expect(await repo.getAbsences('autre')).toEqual([]);
  });

  it('remplace l’absent et garde les autres assignés ; le projet change de responsable', async () => {
    const projectId = 'tproj-2';
    await work.updateProject(projectId, { dueDate: DUE });
    const task = await work.createTask(DEMO_ORG_ID, { projectId, name: 'T', deadline: DUE, assigneeIds: [JEAN, 'friend-1'] });
    await repo.saveAbsence(DEMO_ORG_ID, {
      ...input,
      changes: [
        { kind: 'task', id: task.id, action: 'reassign', to: 'friend-3' },
        { kind: 'project', id: projectId, action: 'reassign', to: 'friend-1' },
      ],
    });
    expect((await work.getTasks(DEMO_ORG_ID, { ids: [task.id] }))[0].assigneeIds).toEqual(['friend-1', 'friend-3']);
    expect((await work.getProjects(DEMO_ORG_ID)).find((p) => p.id === projectId)?.ownerId).toBe('friend-1');
  });

  it('ne confie pas deux fois la même tâche à un assigné déjà présent', async () => {
    const task = await work.createTask(DEMO_ORG_ID, { projectId: 'tproj-2', name: 'T', deadline: DUE, assigneeIds: [JEAN, 'friend-1'] });
    await repo.saveAbsence(DEMO_ORG_ID, { ...input, changes: [{ kind: 'task', id: task.id, action: 'reassign', to: 'friend-1' }] });
    expect((await work.getTasks(DEMO_ORG_ID, { ids: [task.id] }))[0].assigneeIds).toEqual(['friend-1']);
  });

  it('modifier garde la date de la demande ; la clore l’efface', async () => {
    const pending = (await repo.getAbsences(DEMO_ORG_ID))[0];
    const base = { saved: pending, userId: pending.userId, startDay: pending.startDay, endDay: pending.endDay, changes: [] };
    await repo.saveAbsence(DEMO_ORG_ID, { ...base, requestCover: true });
    expect((await repo.getAbsences(DEMO_ORG_ID))[0].coverRequestedAt).toBe(pending.coverRequestedAt);
    await repo.saveAbsence(DEMO_ORG_ID, { ...base, requestCover: false });
    expect((await repo.getAbsences(DEMO_ORG_ID))[0].coverRequestedAt).toBeNull();
  });

  describe('un élément qui n’est plus à couvrir', () => {
    const reassign = (kind: 'task' | 'project', id: string, to = 'friend-1') =>
      repo.saveAbsence(DEMO_ORG_ID, { ...input, changes: [{ kind, id, action: 'reassign', to }] });
    const newTask = async (deadline: string, projectId = 'tproj-3') =>
      (await work.createTask(DEMO_ORG_ID, { projectId, name: 'T', deadline, assigneeIds: [JEAN] })).id;

    it('repoussé après l’absence, dû avant sans être en retard, ou sans échéance : refus', async () => {
      const soon = addDaysToKey(todayKeyInTz(), 1);
      for (const day of ['2032-01-30', soon, '']) {
        await expect(reassign('task', await newTask(day))).rejects.toMatchObject({ code: 'absence_stale_item' });
      }
      await work.updateProject('tproj-2', { dueDate: '2032-02-20' });
      await expect(reassign('project', 'tproj-2')).rejects.toMatchObject({ code: 'absence_stale_item' });
      expect((await repo.getAbsences(DEMO_ORG_ID)).some((a) => a.startDay === input.startDay)).toBe(false);
    });

    it('un retard reste à couvrir', async () => {
      const id = await newTask(addDaysToKey(todayKeyInTz(), -3));
      await reassign('task', id);
      expect((await work.getTasks(DEMO_ORG_ID, { ids: [id] }))[0].assigneeIds).toEqual(['friend-1']);
    });

    it('ne confie rien à qui ne voit pas le projet, ni à un inconnu', async () => {
      await work.updateProject('tproj-2', { dueDate: DUE });
      const id = await newTask(DUE, 'tproj-2');
      await expect(reassign('task', id, 'user-lea')).rejects.toMatchObject({ code: 'absence_target_blind' });
      await expect(reassign('project', 'tproj-2', 'user-lea')).rejects.toMatchObject({ code: 'absence_target_blind' });
      await expect(reassign('task', id, 'inconnu')).rejects.toMatchObject({ code: 'invalid_target' });
      await new LocalStorageOrgTeamsRepository().addTeamMember('team-design', DEMO_ORG_ID, 'user-lea');
      await reassign('task', id, 'user-lea');
      expect((await work.getTasks(DEMO_ORG_ID, { ids: [id] }))[0].assigneeIds).toEqual(['user-lea']);
    });
  });
});
