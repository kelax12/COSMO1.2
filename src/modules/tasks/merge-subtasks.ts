import type { Subtask } from './types';

const same = (a: Subtask, b: Subtask) => a.name === b.name && a.completed === b.completed;

/**
 * Checklist à écrire quand deux appareils y touchent : `mine` part de `base`,
 * `stored` est ce que la base porte maintenant. Un élément que je n'ai pas
 * changé garde la valeur enregistrée ; un ajout d'en face est conservé ; un
 * retrait, d'un côté ou de l'autre, est respecté.
 */
export function mergeSubtasks(base: Subtask[], mine: Subtask[], stored: Subtask[]): Subtask[] {
  const before = new Map(base.map((s) => [s.id, s]));
  const now = new Map(stored.map((s) => [s.id, s]));
  const kept = new Set(mine.map((s) => s.id));

  const merged = mine.flatMap((item) => {
    const origin = before.get(item.id);
    if (!origin || !same(origin, item)) return [item];
    const current = now.get(item.id);
    return current ? [current] : [];
  });
  return [...merged, ...stored.filter((s) => !kept.has(s.id) && !before.has(s.id))];
}
