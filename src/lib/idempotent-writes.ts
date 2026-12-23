// ═══════════════════════════════════════════════════════════════════
// ÉCRITURES REJOUABLES, et suppressions encore en vol
// ═══════════════════════════════════════════════════════════════════
//
// Une coupure ne dit pas si le serveur a écrit : rejouer une création la
// double, rejouer une bascule l'annule. Seules les écritures qui posent une
// valeur ou suppriment par identifiant rendent le même état jouées deux fois.
// Elles se déclarent par leur `mutationKey` ; `App.tsx` leur attache la reprise.

import type { MutationStatus, QueryClient } from '@tanstack/react-query';

export const IDEMPOTENT_WRITE = 'idempotent-write';

type Entity = 'task' | 'event' | 'habit' | 'okr' | 'list' | 'category';

export const updateKey = (entity: Entity) => [IDEMPOTENT_WRITE, 'update', entity] as const;
/** La variable de la mutation doit être l'identifiant supprimé. */
export const deleteKey = (entity: Entity) => [IDEMPOTENT_WRITE, 'delete', entity] as const;

/** « Annuler » : la variable de la mutation porte l'instantané (`id`). */
export const restoreKey = (entity: Entity) => ['restore', entity] as const;

/** Attend la mutation en vol visée ; `null` s'il n'y en a pas. */
async function settled(
  client: QueryClient,
  mutationKey: readonly unknown[],
  matches: (variables: unknown) => boolean,
): Promise<MutationStatus | null> {
  const cache = client.getMutationCache();
  const pending = cache.find({ mutationKey, status: 'pending', predicate: (m) => matches(m.state.variables) });
  if (!pending) return null;
  await new Promise<void>((resolve) => {
    const stop = cache.subscribe(() => {
      if (pending.state.status === 'pending') return;
      stop();
      resolve();
    });
  });
  return pending.state.status;
}

/**
 * Attend la suppression de `id` si elle est encore en vol. « Annuler » cliqué
 * trop tôt recréait une ligne encore présente (refus), puis la suppression
 * aboutissait : l'objet était perdu.
 *
 * @returns `false` si la suppression a échoué : la ligne est toujours là, il
 *   n'y a rien à recréer.
 */
export async function settlePendingDelete(client: QueryClient, entity: Entity, id: string): Promise<boolean> {
  return (await settled(client, deleteKey(entity), (v) => v === id)) !== 'error';
}

/** Attend la restauration de `id` si elle est en vol : un créneau ne revient pas avant sa tâche (clé étrangère). */
export async function settlePendingRestore(client: QueryClient, entity: Entity, id: string): Promise<void> {
  await settled(client, restoreKey(entity), (v) => (v as { id?: unknown } | undefined)?.id === id);
}
