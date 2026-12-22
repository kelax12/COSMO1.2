// @vitest-environment jsdom
// Les règles communes aux deux modes sont dans `team-links.contract.ts`.
import { beforeEach, expect, it } from 'vitest';
import { DEMO_ORG_ID } from '@/modules/team-projects/local.seed';
import { TEAM_LINKS_STORAGE_KEY } from './constants';
import { LocalStorageTeamLinksRepository } from './local.repository';
import { seedLinks } from './local.seed';
import { safeHref } from './rules';

const repo = new LocalStorageTeamLinksRepository();
beforeEach(() => localStorage.clear());

it('sème trois liens sur un projet et deux sur une tâche, tous ouvrables', async () => {
  expect(await repo.getLinks({ kind: 'project', id: 'tproj-1' })).toHaveLength(3);
  expect(await repo.getLinks({ kind: 'task', id: 'ttask-3' })).toHaveLength(2);
  expect(await repo.getLinks({ kind: 'project', id: 'tproj-2' })).toEqual([]);
  expect(seedLinks().every((l) => safeHref(l.url) === l.url)).toBe(true);
  expect(await repo.getMyLinks()).toHaveLength(2);
});

it('une clé corrompue repart du jeu d’exemple ; un élément inconnu refuse l’ajout', async () => {
  localStorage.setItem(TEAM_LINKS_STORAGE_KEY, '{');
  expect(await repo.getLinks({ kind: 'project', id: 'tproj-1' })).toHaveLength(3);
  await expect(repo.addLink({ orgId: DEMO_ORG_ID, parent: { kind: 'project', id: 'x' }, url: 'https://a.fr', title: null }))
    .rejects.toMatchObject({ code: 'not_allowed' });
});
