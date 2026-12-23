// ═══════════════════════════════════════════════════════════════════
// Vider un dossier de stockage, sous-dossiers compris. Rejouable.
//
// Les policies laissent un compte écrire tout nom sous `<uid>/` : effacer un
// seul nom connu n'efface pas le dossier.
//
// TS PUR, aucune API Deno, aucun `npm:` (`src/edge-account-erasure.guard.test.ts`).
// ═══════════════════════════════════════════════════════════════════

export interface StorageBucket {
  /** `id: null` : l'entrée est un dossier. */
  list(path: string, options?: { limit?: number }): Promise<{ data: { name: string; id: string | null }[] | null; error: { message: string } | null }>
  remove(paths: string[]): Promise<{ error: { message: string } | null }>
}

const PAGE = 1000

/** Rend la première erreur rencontrée, `null` quand le dossier est vide. */
export async function removeFolder(bucket: StorageBucket, path: string): Promise<{ message: string } | null> {
  for (;;) {
    const { data, error } = await bucket.list(path, { limit: PAGE })
    if (error) return error
    const entries = data ?? []
    for (const dir of entries.filter((e) => e.id === null)) {
      const nested = await removeFolder(bucket, `${path}/${dir.name}`)
      if (nested) return nested
    }
    const files = entries.filter((e) => e.id !== null).map((e) => `${path}/${e.name}`)
    if (files.length > 0) {
      const { error: removeError } = await bucket.remove(files)
      if (removeError) return removeError
    }
    if (entries.length < PAGE) return null
  }
}
