// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStorageWeeklyShareRepository } from './local.repository';
import type { WeeklySnapshot } from './types';

const snapshot = (activity: number): WeeklySnapshot => ({
  v: 1,
  weekStart: '2026-11-23',
  tasksCompleted: activity,
  tasksCreated: 0,
  habitChecks: 0,
  habitSlots: 0,
  habits: [],
  okrs: [],
  activity,
});

describe('LocalStorageWeeklyShareRepository : activer → publier → lire → révoquer', () => {
  beforeEach(() => localStorage.clear());

  it('rien de public avant le premier opt-in', async () => {
    const repo = new LocalStorageWeeklyShareRepository();
    expect(await repo.getMine()).toBeNull();
  });

  it('publie, sert la page publique par jeton, puis la tue à la révocation', async () => {
    const repo = new LocalStorageWeeklyShareRepository();
    const mine = await repo.publish({ snapshot: snapshot(3), indexable: true, displayName: ' Axel ', image: null });
    expect(mine.enabled).toBe(true);
    expect(mine.displayName).toBe('Axel');

    const pub = await repo.getPublic(mine.token);
    expect(pub?.snapshot.tasksCompleted).toBe(3);
    expect(pub?.indexable).toBe(true);
    expect(await repo.getPublic('00000000-0000-4000-8000-000000000000')).toBeNull();

    await repo.revoke();
    expect(await repo.getPublic(mine.token)).toBeNull();
    const after = await repo.getMine();
    expect(after?.enabled).toBe(false);
    expect(after?.token).not.toBe(mine.token);
  });

  it('une semaine vide n\'est jamais indexable, même demandée', async () => {
    const repo = new LocalStorageWeeklyShareRepository();
    const mine = await repo.publish({ snapshot: snapshot(0), indexable: true, displayName: null, image: null });
    expect((await repo.getPublic(mine.token))?.indexable).toBe(false);
  });

  it('republier garde le même lien', async () => {
    const repo = new LocalStorageWeeklyShareRepository();
    const a = await repo.publish({ snapshot: snapshot(1), indexable: false, displayName: null, image: null });
    const b = await repo.publish({ snapshot: snapshot(2), indexable: false, displayName: null, image: null });
    expect(b.token).toBe(a.token);
  });
});
