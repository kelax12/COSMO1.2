// TEAM-ATTACHMENTS : retraits en attente, le temps d'« Annuler ».
//
// Un retrait part après `UNDO_MS`, ou tout de suite quand le bloc se démonte ou
// que la page se ferme. Une seule porte de sortie, `flush`, qui change l'état
// AVANT d'envoyer : minuterie, démontage et fermeture ne peuvent pas l'envoyer
// deux fois. Le journal (`localStorage`) couvre une page fermée avant la
// réponse : le retrait est rejoué à la prochaine ouverture d'un bloc.
import { safeGetItem, safeParseArray, safeSetItem } from '@/lib/safe-json';
import { LINK_REMOVALS_STORAGE_KEY, UNDO_MS } from './constants';

/** `undo` : la ligne propose « Annuler ». `sending` : la ligne est masquée. */
export type RemovalState = 'undo' | 'sending';

interface Entry { id: string; userId: string; at: number }

export interface Removal {
  id: string;
  userId: string;
  /** Efface, puis met le cache à jour : appelée une fois au plus. */
  send: () => Promise<void>;
  onError: (error: unknown) => void;
}

/** Marge avant de rejouer : un autre onglet peut encore attendre son « Annuler ». */
const REPLAY_AFTER_MS = UNDO_MS * 2;

interface Pending extends Removal {
  state: RemovalState;
  timer: ReturnType<typeof setTimeout>;
  /** L'envoi en cours : un second appel l'attend, il n'en lance pas un autre. */
  sending?: Promise<void>;
}

const pending = new Map<string, Pending>();
let states: ReadonlyMap<string, RemovalState> = new Map();
let leaving = false;
const listeners = new Set<() => void>();

const publish = () => {
  states = new Map([...pending].map(([id, r]) => [id, r.state]));
  listeners.forEach((listener) => listener());
};

const readJournal = (): Entry[] => safeParseArray<Entry>(safeGetItem(LINK_REMOVALS_STORAGE_KEY)) ?? [];
const forget = (id: string) => safeSetItem(LINK_REMOVALS_STORAGE_KEY, JSON.stringify(readJournal().filter((e) => e.id !== id)));

const codeOf = (error: unknown) => (error as { code?: string } | null)?.code;

export const removalStates = () => states;

export const subscribeToRemovals = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function scheduleRemoval(removal: Removal): void {
  const { id, userId } = removal;
  if (pending.has(id)) return;
  safeSetItem(LINK_REMOVALS_STORAGE_KEY, JSON.stringify([...readJournal(), { id, userId, at: Date.now() }]));
  pending.set(id, { ...removal, state: 'undo', timer: setTimeout(() => void flushRemovals([id]), UNDO_MS) });
  publish();
}

export function undoRemoval(id: string): void {
  const removal = pending.get(id);
  if (removal?.state !== 'undo') return;
  clearTimeout(removal.timer);
  pending.delete(id);
  forget(id);
  publish();
}

async function send(removal: Pending): Promise<void> {
  const { id } = removal;
  try {
    await removal.send();
    forget(id);
  } catch (error) {
    // Page en train de se fermer : la requête a pu être coupée, le journal reste.
    if (!leaving) {
      forget(id);
      removal.onError(error);
    }
  }
  pending.delete(id);
  publish();
}

function flush(id: string): Promise<void> | undefined {
  const removal = pending.get(id);
  if (removal?.state === 'undo') {
    clearTimeout(removal.timer);
    removal.state = 'sending';
    publish();
    removal.sending = send(removal);
  }
  return removal?.sending;
}

/** Envoie tout de suite les retraits de ces liens, et attend leur fin. */
export const flushRemovals = (ids: Iterable<string>): Promise<unknown> => Promise.all([...ids].map(flush));

/** Rejoue ce qu'une page fermée n'a pas pu envoyer. Rend vrai si un lien est parti. */
export async function replayRemovals(userId: string, send: (id: string) => Promise<void>): Promise<boolean> {
  let done = false;
  for (const { id, userId: owner, at } of readJournal()) {
    if (owner !== userId || pending.has(id) || Date.now() - at < REPLAY_AFTER_MS) continue;
    try {
      await send(id);
      done = true;
    } catch (error) {
      // Panne : on réessaiera. Refus : inutile d'insister.
      if (codeOf(error) !== 'not_allowed') continue;
    }
    forget(id);
  }
  return done;
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    leaving = true;
    void flushRemovals([...pending.keys()]);
  });
  // Page rendue par le cache de navigation : elle continue de vivre.
  window.addEventListener('pageshow', () => { leaving = false; });
}
