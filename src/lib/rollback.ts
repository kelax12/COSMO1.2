// ═══════════════════════════════════════════════════════════════════
// RETOUR ARRIÈRE D'UNE ÉCRITURE OPTIMISTE
// ═══════════════════════════════════════════════════════════════════
//
// L'instantané date d'avant l'écriture refusée. Une AUTRE modification réussie
// entre-temps n'y est pas : la remettre à l'écran la masquerait. On rend donc
// l'instantané tout de suite, puis on relit la base.

import type { QueryClient, QueryKey } from '@tanstack/react-query';

export function rollbackQueries(
  queryClient: QueryClient,
  snapshot: ReadonlyArray<readonly [QueryKey, unknown]> | undefined,
): void {
  if (!snapshot) return;
  for (const [key, data] of snapshot) {
    if (data === undefined) continue;
    queryClient.setQueryData(key, data);
    void queryClient.invalidateQueries({ queryKey: key, exact: true });
  }
}
