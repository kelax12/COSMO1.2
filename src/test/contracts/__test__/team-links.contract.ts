// Contrat de `ITeamLinksRepository` (mig. 285), démo et Supabase. Cadre : `./harness.ts`.
import { beforeAll, describe, expect } from 'vitest';
import type { ITeamLinksRepository, LinkParent } from '@/modules/team-attachments';
import type { ITeamProjectsRepository } from '@/modules/team-projects';
import { contractCase, rejects, type ContractOptions } from './harness';

export interface TeamLinksContractContext {
  repo: ITeamLinksRepository;
  work: ITeamProjectsRepository;
  orgId: string;
  /** Le joueur : administrateur. */
  userId: string;
  projectId: string;
  newTaskId: () => Promise<string>;
}

export function teamLinksContract(side: string, make: () => Promise<TeamLinksContractContext>, opts?: ContractOptions): void {
  describe(`contrat ITeamLinksRepository · ${side}`, () => {
    let ctx: TeamLinksContractContext;
    const newTask = async (): Promise<LinkParent> => ({ kind: 'task', id: await ctx.newTaskId() });
    const add = (parent: LinkParent, url = 'https://figma.com/x', title: string | null = null) =>
      ctx.repo.addLink({ orgId: ctx.orgId, parent, url, title });
    beforeAll(async () => { ctx = await make(); });

    contractCase(opts, 'ajoute, relit dans l’ordre et retire, projet et tâche séparés', async () => {
      const project: LinkParent = { kind: 'project', id: ctx.projectId };
      const task = await newTask();
      const first = await add(project, 'https://figma.com/a', 'Maquettes');
      const second = await add(project, 'http://intranet/b');
      await add(task);
      expect(first).toMatchObject({ authorId: ctx.userId, projectId: ctx.projectId, taskId: null, title: 'Maquettes' });
      expect((await ctx.repo.getLinks(project))?.map((l) => l.id)).toEqual([first.id, second.id]);
      expect(await ctx.repo.getLinks(task)).toHaveLength(1);
      expect((await ctx.repo.getMyLinks()).map((l) => l.id)).toEqual(expect.arrayContaining([first.id, second.id]));
      await ctx.repo.removeLink(first.id);
      expect((await ctx.repo.getLinks(project))?.map((l) => l.id)).toEqual([second.id]);
      await expect(ctx.repo.removeLink(first.id)).rejects.toMatchObject({ code: 'not_found' });
    });

    contractCase(opts, 'refuse une adresse dangereuse et un titre hors bornes', async () => {
      const task = await newTask();
      for (const url of ['javascript:alert(1)', 'data:text/html,x', 'https://moi:secret@figma.com', 'https://figma.com/a b']) {
        expect(await rejects(add(task, url)), url).toBe(true);
      }
      expect(await rejects(add(task, undefined, '  '))).toBe(true);
      expect(await rejects(add(task, undefined, 't'.repeat(161)))).toBe(true);
      expect(await ctx.repo.getLinks(task)).toEqual([]);
    });

    contractCase(opts, 'refuse le 21e lien', async () => {
      const task = await newTask();
      for (let i = 0; i < 20; i += 1) await add(task, `https://figma.com/${i}`);
      await expect(add(task)).rejects.toMatchObject({ code: 'attachment_limit' });
      expect(await ctx.repo.getLinks(task)).toHaveLength(20);
    }, 30_000);

    contractCase(opts, 'corbeille : les liens suivent la tâche', async () => {
      const task = await newTask();
      const link = await add(task);
      await ctx.work.deleteTask(task.id);
      expect(await ctx.repo.getLinks(task)).toEqual([]);
      expect(await rejects(add(task))).toBe(true);
      await ctx.work.restoreTask(task.id);
      expect((await ctx.repo.getLinks(task))?.map((l) => l.id)).toEqual([link.id]);
    });

    contractCase(opts, 'projet archivé : lecture seule', async () => {
      const id = (await ctx.work.createProject(ctx.orgId, { name: 'Projet archivé des liens' })).id;
      const project: LinkParent = { kind: 'project', id };
      await add(project);
      await ctx.work.updateProject(id, { archived: true });
      expect(await rejects(add(project))).toBe(true);
      expect(await ctx.repo.getLinks(project)).toHaveLength(1);
    });
  });
}
