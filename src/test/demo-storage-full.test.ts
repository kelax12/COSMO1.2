// Démo sur un stockage plein ou bloqué : LIRE rend le jeu de démonstration (un
// semis raté ne coûte rien), ÉCRIRE lève (sinon la saisie disparaît sans signal).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LocalStorageTasksRepository } from '@/modules/tasks/local.repository';
import { LocalStorageHabitsRepository } from '@/modules/habits/local.repository';
import { LocalStorageEventsRepository } from '@/modules/events/local.repository';
import { LocalStorageCategoriesRepository } from '@/modules/categories/local.repository';
import { LocalStorageListsRepository } from '@/modules/lists/local.repository';
import { LocalStorageOKRsRepository } from '@/modules/okrs/local.repository';
import { LocalStorageKRCompletionsRepository } from '@/modules/kr-completions/local.repository';

const real = globalThis.localStorage;

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => { throw new DOMException('full', 'QuotaExceededError'); },
    removeItem: () => undefined,
    clear: () => undefined,
  });
});
afterEach(() => { vi.stubGlobal('localStorage', real); });

describe('stockage plein', () => {
  it.each<[string, () => Promise<unknown[]>]>([
    ['tâches', () => new LocalStorageTasksRepository().listAll()],
    ['habitudes', () => new LocalStorageHabitsRepository().fetchHabits()],
    ['événements', () => new LocalStorageEventsRepository().getAll()],
    ['catégories', () => new LocalStorageCategoriesRepository().getAll()],
    ['listes', () => new LocalStorageListsRepository().getAll()],
    ['OKR', () => new LocalStorageOKRsRepository().getAll()],
    ['journal des résultats clés', () => new LocalStorageKRCompletionsRepository().getAllForExport()],
  ])('%s : la lecture rend le jeu de démonstration', async (_label, read) => {
    expect((await read()).length).toBeGreaterThan(0);
  });

  it('une création lève, avec un code que l interface sait dire', async () => {
    await expect(new LocalStorageListsRepository().create({ name: 'Courses', color: 'blue' } as never))
      .rejects.toMatchObject({ code: 'storage_full' });
  });
});
