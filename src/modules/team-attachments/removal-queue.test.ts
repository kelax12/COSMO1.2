// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LINK_REMOVALS_STORAGE_KEY, UNDO_MS } from './constants';
import { flushRemovals, removalStates, replayRemovals, scheduleRemoval, undoRemoval } from './removal-queue';

const journal = () => JSON.parse(localStorage.getItem(LINK_REMOVALS_STORAGE_KEY) ?? '[]') as { id: string }[];
const schedule = (id: string, send: () => Promise<void> = async () => undefined) => {
  const spy = vi.fn(send);
  const onError = vi.fn();
  scheduleRemoval({ id, userId: 'u', send: spy, onError });
  return { send: spy, onError };
};

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(async () => {
  window.dispatchEvent(new Event('pageshow'));
  await flushRemovals([...removalStates().keys()]);
  vi.useRealTimers();
});

describe('file des retraits', () => {
  it('part une seule fois, après le délai', async () => {
    const { send } = schedule('a');
    await vi.advanceTimersByTimeAsync(UNDO_MS - 1);
    expect(send).not.toHaveBeenCalled();
    expect(removalStates().get('a')).toBe('undo');
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(removalStates().size).toBe(0);
    expect(journal()).toEqual([]);
  });

  it('« Annuler » : rien ne part', async () => {
    const { send } = schedule('a');
    undoRemoval('a');
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    expect(send).not.toHaveBeenCalled();
    expect(journal()).toEqual([]);
  });

  it('démontage, fermeture et minuterie ensemble : un seul envoi, et l’on attend celui en cours', async () => {
    let finish = () => {};
    const { send } = schedule('a', () => new Promise<void>((resolve) => { finish = resolve; }));
    void flushRemovals(['a']);
    window.dispatchEvent(new Event('pagehide'));
    undoRemoval('a');
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    const waited = vi.fn();
    void flushRemovals(['a']).then(waited);
    await vi.advanceTimersByTimeAsync(0);
    expect(waited).not.toHaveBeenCalled();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(waited).toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('un échec se dit et rend le lien', async () => {
    const { onError } = schedule('a', () => Promise.reject(new Error('panne')));
    await flushRemovals(['a']);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(removalStates().size).toBe(0);
    expect(journal()).toEqual([]);
  });

  it('page fermée avant la réponse : le retrait est rejoué plus tard, pour la même personne', async () => {
    const { onError } = schedule('a', () => Promise.reject(new Error('coupé')));
    window.dispatchEvent(new Event('pagehide'));
    await vi.advanceTimersByTimeAsync(0);
    expect(onError).not.toHaveBeenCalled();
    expect(journal()).toHaveLength(1);

    const send = vi.fn(async (_id: string) => undefined);
    // Trop tôt : un autre onglet peut encore attendre son « Annuler ».
    expect(await replayRemovals('u', send)).toBe(false);
    vi.setSystemTime(Date.now() + UNDO_MS * 3);
    expect(await replayRemovals('autre', send)).toBe(false);
    expect(await replayRemovals('u', send)).toBe(true);
    expect(send.mock.calls).toEqual([['a']]);
    expect(journal()).toEqual([]);
  });

  it('rejeu : une panne garde le journal, un refus le vide', async () => {
    localStorage.setItem(LINK_REMOVALS_STORAGE_KEY, JSON.stringify([{ id: 'a', userId: 'u', at: 0 }]));
    await replayRemovals('u', () => Promise.reject(new Error('panne')));
    expect(journal()).toHaveLength(1);
    await replayRemovals('u', () => Promise.reject(Object.assign(new Error(), { code: 'not_allowed' })));
    expect(journal()).toEqual([]);
  });
});
