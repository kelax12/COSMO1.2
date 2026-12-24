// @vitest-environment jsdom
// Couverture métier (audit P0a) : LocalStorageEventsRepository (démo) —
// CRUD, filtres temporels, pagination curseur.
import { describe, it, expect, beforeEach } from 'vitest';
import { LocalStorageEventsRepository } from './local.repository';
import { EVENTS_STORAGE_KEY } from './constants';
import type { CalendarEvent } from './types';

const seed = (rows: CalendarEvent[]) => localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(rows));
const ev = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e' + Math.random().toString(36).slice(2, 7),
  title: 'Event', start: '2026-06-10T10:00:00.000Z', end: '2026-06-10T11:00:00.000Z',
  color: '#000', description: '', ...over,
});

let repo: LocalStorageEventsRepository;
beforeEach(() => {
  localStorage.clear();
  repo = new LocalStorageEventsRepository();
});

describe('LocalStorageEventsRepository', () => {
  it('seede les événements démo au premier accès', async () => {
    const all = await repo.getAll();
    expect(all.length).toBeGreaterThan(0);
    expect(localStorage.getItem(EVENTS_STORAGE_KEY)).not.toBeNull();
  });

  it('getByTaskId', async () => {
    seed([ev({ id: 'e1', taskId: 't1' }), ev({ id: 'e2' })]);
    expect((await repo.getByTaskId('t1')).map((e) => e.id)).toEqual(['e1']);
  });

  it('getFiltered applique les bornes start/end', async () => {
    seed([
      ev({ id: 'old', start: '2026-01-01T10:00:00.000Z', end: '2026-01-01T11:00:00.000Z' }),
      ev({ id: 'mid', start: '2026-06-01T10:00:00.000Z', end: '2026-06-01T11:00:00.000Z' }),
      ev({ id: 'new', start: '2026-12-01T10:00:00.000Z', end: '2026-12-01T11:00:00.000Z' }),
    ]);
    const res = await repo.getFiltered({
      startAfter: '2026-03-01T00:00:00.000Z',
      startBefore: '2026-09-01T00:00:00.000Z',
    });
    expect(res.map((e) => e.id)).toEqual(['mid']);
  });

  it('create / update / delete avec garde introuvable', async () => {
    seed([]);
    const created = await repo.create({ title: 'Neuf', start: '2026-06-10T10:00:00.000Z', end: '2026-06-10T11:00:00.000Z', color: '#fff' } as never);
    expect(created.id).toBeTruthy();
    const updated = await repo.update(created.id, { title: 'Modifié' });
    expect(updated.title).toBe('Modifié');
    await expect(repo.update('absent', { title: 'x' })).rejects.toThrow();
    await repo.delete(created.id);
    expect((await repo.getAll()).some((e) => e.id === created.id)).toBe(false);
    // Identifiant inconnu : sans effet, comme le DELETE de la base (contrat de parité).
    await expect(repo.delete('absent')).resolves.toBeUndefined();
  });

  it('getPage pagine avec curseur', async () => {
    seed([ev({ id: 'e1' }), ev({ id: 'e2' }), ev({ id: 'e3' })]);
    const p1 = await repo.getPage({ limit: 2 });
    // Début décroissant, départage par identifiant décroissant : l'ordre de la base.
    expect(p1.data.map((e) => e.id)).toEqual(['e3', 'e2']);
    expect(p1.hasMore).toBe(true);
    const p2 = await repo.getPage({ limit: 2, cursor: 'e2' });
    expect(p2.data.map((e) => e.id)).toEqual(['e1']);
    expect(p2.hasMore).toBe(false);
  });

  // Agenda d'un membre géré (événements d'équipe) : pas de contrat joué sur la base
  // (il exige une hiérarchie à deux comptes, cf. events.contract.ts), la démo se teste seule.
  it('createForUser / getWindowForUser : fenêtre par début croissant, auteur = le manager', async () => {
    const win = ['2090-03-01T00:00:00.000Z', '2090-03-31T00:00:00.000Z'] as const;
    const late = await repo.createForUser('member-x', { title: 'Tard', start: '2090-03-12T10:00:00.000Z', end: '2090-03-12T11:00:00.000Z' });
    const early = await repo.createForUser('member-x', { title: 'Tôt', start: '2090-03-10T10:00:00.000Z', end: '2090-03-10T11:00:00.000Z' });
    expect(late.createdBy).toBe('demo-user');
    expect((await repo.getWindowForUser('member-x', ...win)).map((e) => e.id)).toEqual([early.id, late.id]);
    expect((await repo.getWindow(...win)).map((e) => e.id)).not.toContain(early.id);
    const updated = await repo.update(early.id, { title: 'Tôt 2', color: undefined });
    expect(updated.title).toBe('Tôt 2');
  });

  it('agenda d’un membre : le personnel est « occupé », sans contenu, et bloque (mig. 298)', async () => {
    const at = (day: number, h: number) => new Date(2090, 2, day, h).toISOString();
    const prive = (id: string, start: string, end: string, extra = {}) => ({ id, title: 'Médecin', start, end, isPrivate: true, ...extra });
    localStorage.setItem('cosmo_demo_member_events', JSON.stringify({ 'member-y': [
      prive('p1', at(6, 9), at(6, 10)), prive('p2', at(6, 9), at(6, 11)),
      prive('p3', at(7, 8), at(7, 9), { recurrence: 'weekly' }),
    ] }));
    const win = [at(6, 0), at(15, 0)] as const;
    expect(await repo.getWindowForUser('member-y', ...win)).toEqual([]);
    expect(await repo.getBusyForUser('member-y', ...win)).toEqual([
      { start: at(6, 9), end: at(6, 11) }, { start: at(7, 8), end: at(7, 9) }, { start: at(14, 8), end: at(14, 9) },
    ]);
    const poser = (start: string, end: string, extra = {}) => repo.createForUser('member-y', { title: 'Point', start, end, ...extra });
    await expect(poser(at(6, 10), at(6, 12))).rejects.toMatchObject({ code: 'member_busy' });
    await expect(poser(at(8, 8), at(8, 9), { recurrence: 'daily' })).rejects.toMatchObject({ code: 'member_busy' });
    expect((await poser(at(6, 11), at(6, 12))).title).toBe('Point');
  });
});
