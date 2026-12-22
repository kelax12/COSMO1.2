// Contrat de `IOrgAbsencesRepository` (mig. 275), démo et Supabase. Cadre : `./harness.ts`.
import { beforeAll, describe, expect } from 'vitest';
import type { IOrgAbsencesRepository } from '@/modules/org-absences';
import type { ITeamProjectsRepository } from '@/modules/team-projects';
import { contractCase, rejects, type ContractOptions } from './harness';

export interface OrgAbsencesContractContext {
  repo: IOrgAbsencesRepository;
  work: ITeamProjectsRepository;
  orgId: string;
  /** Le joueur : administrateur, sans absence sur les dates du contrat. */
  userId: string;
  /** Une tâche ouverte assignée au joueur. */
  newTaskId: (deadline: string) => Promise<string>;
}

export function orgAbsencesContract(
  side: string,
  make: () => Promise<OrgAbsencesContractContext>,
  opts?: ContractOptions,
): void {
  describe(`contrat IOrgAbsencesRepository · ${side}`, () => {
    let ctx: OrgAbsencesContractContext;
    const save = (startDay: string, endDay: string, extra = {}) =>
      ctx.repo.saveAbsence(ctx.orgId, { userId: ctx.userId, startDay, endDay, changes: [], requestCover: false, ...extra });
    const find = async (id: string) => (await ctx.repo.getAbsences(ctx.orgId)).find((a) => a.id === id);
    beforeAll(async () => {
      ctx = await make();
    });

    contractCase(opts, 'crée, relit, modifie puis supprime une absence', async () => {
      const id = await save('2031-01-06', '2031-01-06', { requestCover: true });
      expect(await find(id)).toMatchObject({ startDay: '2031-01-06', endDay: '2031-01-06', userId: ctx.userId });
      expect((await find(id))?.coverRequestedAt).toBeTruthy();
      expect(await save('2031-01-06', '2031-01-10', { saved: await find(id) })).toBe(id);
      expect(await find(id)).toMatchObject({ endDay: '2031-01-10', coverRequestedAt: null });
      await ctx.repo.deleteAbsence(id);
      expect(await find(id)).toBeUndefined();
      expect(await rejects(ctx.repo.deleteAbsence(id))).toBe(true);
    });

    contractCase(opts, 'n’écrase pas une absence modifiée depuis l’ouverture', async () => {
      const id = await save('2031-07-07', '2031-07-11', { requestCover: true });
      const opened = await find(id);
      await save('2031-07-07', '2031-07-16', { saved: opened, requestCover: true });
      await expect(save('2031-07-07', '2031-07-11', { saved: opened })).rejects.toMatchObject({ code: 'absence_changed' });
      const current = await find(id);
      expect(current).toMatchObject({ endDay: '2031-07-16', coverRequestedAt: opened?.coverRequestedAt });
      // Mêmes dates, mais la demande a été close entre-temps.
      await save('2031-07-07', '2031-07-16', { saved: current });
      await expect(save('2031-07-07', '2031-07-16', { saved: current })).rejects.toMatchObject({ code: 'absence_changed' });
    });

    contractCase(opts, 'refuse des dates inversées, trop longues ou qui se chevauchent', async () => {
      expect(await rejects(save('2031-02-10', '2031-02-09'))).toBe(true);
      expect(await rejects(save('2031-02-10', '2032-02-20'))).toBe(true);
      await save('2031-03-03', '2031-03-07');
      expect(await rejects(save('2031-03-07', '2031-03-12'))).toBe(true);
      await save('2031-03-08', '2031-03-12');
    });

    contractCase(opts, 'reporte une tâche au-delà du retour seulement', async () => {
      const id = await ctx.newTaskId('2031-04-08');
      const postpone = (day: string) => ({ changes: [{ kind: 'task', id, action: 'postpone', day }] });
      expect(await rejects(save('2031-04-07', '2031-04-11', postpone('2031-04-11')))).toBe(true);
      await save('2031-04-07', '2031-04-11', postpone('2031-04-14'));
      expect((await ctx.work.getTasks(ctx.orgId, { ids: [id] }))[0].deadline).toBe('2031-04-14');
    });

    contractCase(opts, 'ne rapproche pas une échéance repoussée après l’absence', async () => {
      const id = await ctx.newTaskId('2031-08-05');
      await ctx.work.updateTask(id, { deadline: '2031-08-29' });
      const changes = [{ kind: 'task', id, action: 'postpone', day: '2031-08-11' }];
      await expect(save('2031-08-04', '2031-08-08', { changes })).rejects.toMatchObject({ code: 'absence_stale_item' });
      expect((await ctx.work.getTasks(ctx.orgId, { ids: [id] }))[0].deadline).toBe('2031-08-29');
    });

    contractCase(opts, 'une ligne périmée annule tout, absence comprise', async () => {
      const id = await ctx.newTaskId('2031-05-06');
      const done = await ctx.newTaskId('2031-05-06');
      await ctx.work.updateTask(done, { completed: true });
      const changes = [id, done].map((x) => ({ kind: 'task', id: x, action: 'postpone', day: '2031-05-12' }));
      expect(await rejects(save('2031-05-05', '2031-05-09', { changes }))).toBe(true);
      expect((await ctx.repo.getAbsences(ctx.orgId)).some((a) => a.startDay === '2031-05-05')).toBe(false);
      expect((await ctx.work.getTasks(ctx.orgId, { ids: [id] }))[0].deadline).toBe('2031-05-06');
    });

    contractCase(opts, 'on ne se confie pas une tâche à soi-même', async () => {
      const id = await ctx.newTaskId('2031-06-03');
      const changes = [{ kind: 'task', id, action: 'reassign', to: ctx.userId }];
      expect(await rejects(save('2031-06-02', '2031-06-06', { changes }))).toBe(true);
    });
  });
}
