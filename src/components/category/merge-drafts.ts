import type { Category } from '@/modules/categories';

const EDITABLE = ['name', 'color', 'parentId', 'position'] as const;

/**
 * Reporte une relecture du serveur dans le brouillon en cours, champ par champ :
 * ce que la personne a modifié reste, le reste suit la base. Remplacer le
 * brouillon par la relecture effaçait la saisie ; l'ignorer ferait passer une
 * catégorie créée ailleurs pour une suppression à l'enregistrement.
 */
export function mergeCategoryDrafts(before: readonly Category[], after: readonly Category[], drafts: readonly Category[]): Category[] {
  const previous = new Map(before.map((c) => [c.id, c]));
  const current = new Map(after.map((c) => [c.id, c]));
  const kept = drafts.flatMap((draft) => {
    const was = previous.get(draft.id);
    const now = current.get(draft.id);
    if (!was) return [draft];
    if (!now) return [];
    const edits = Object.fromEntries(EDITABLE.filter((f) => draft[f] !== was[f]).map((f) => [f, draft[f]]));
    return [{ ...now, ...edits }];
  });
  const known = new Set(drafts.map((c) => c.id));
  return [...kept, ...after.filter((c) => !previous.has(c.id) && !known.has(c.id))];
}

/** Un brouillon créé en base prend son vrai identifiant : un second essai ne le recrée pas. */
export function adoptCreatedId(drafts: readonly Category[], tempId: string, id: string): Category[] {
  return drafts
    .filter((c) => c.id !== id)
    .map((c) => ({ ...c, id: c.id === tempId ? id : c.id, parentId: c.parentId === tempId ? id : c.parentId }));
}
