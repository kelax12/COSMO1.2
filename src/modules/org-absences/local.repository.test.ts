// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { DEMO_ORG_ID } from '@/modules/team-projects/local.seed';
import { LocalStorageOrgAbsencesRepository } from './local.repository';

const repo = new LocalStorageOrgAbsencesRepository();
const work = new LocalStorageTeamProjectsRepository();
const JEAN = 'friend-2';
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
    const task = await work.createTask(DEMO_ORG_ID, { projectId, name: 'T', assigneeIds: [JEAN, 'friend-1'] });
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
    const task = await work.createTask(DEMO_ORG_ID, { projectId: 'tproj-2', name: 'T', assigneeIds: [JEAN, 'friend-1'] });
    await repo.saveAbsence(DEMO_ORG_ID, { ...input, changes: [{ kind: 'task', id: task.id, action: 'reassign', to: 'friend-1' }] });
    expect((await work.getTasks(DEMO_ORG_ID, { ids: [task.id] }))[0].assigneeIds).toEqual(['friend-1']);
  });

  it('modifier garde la date de la demande ; la clore l’efface', async () => {
    const pending = (await repo.getAbsences(DEMO_ORG_ID))[0];
    const base = { id: pending.id, userId: pending.userId, startDay: pending.startDay, endDay: pending.endDay, changes: [] };
    await repo.saveAbsence(DEMO_ORG_ID, { ...base, requestCover: true });
    expect((await repo.getAbsences(DEMO_ORG_ID))[0].coverRequestedAt).toBe(pending.coverRequestedAt);
    await repo.saveAbsence(DEMO_ORG_ID, { ...base, requestCover: false });
    expect((await repo.getAbsences(DEMO_ORG_ID))[0].coverRequestedAt).toBeNull();
  });
});
