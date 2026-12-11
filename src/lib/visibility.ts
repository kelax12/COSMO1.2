// ═══════════════════════════════════════════════════════════════════
// Visibilité d'un élément sur le profil (mig. 269, profil social)
//
// Trois niveaux décidés par Axel : Privé, Amis (tous les amis), Public.
// Habitudes : niveau propre seul. OKR, tâches, catégories : `null` = « Comme la
// catégorie » (héritée de la plus proche catégorie parente réglée), sinon le
// réglage propre l'emporte. La frontière est `get_profile` côté serveur : ce
// fichier ne fait que nommer les valeurs.
// ═══════════════════════════════════════════════════════════════════

export type Visibility = 'private' | 'friends' | 'public';

export const VISIBILITY_LEVELS: readonly Visibility[] = ['private', 'friends', 'public'];

/** Lit une valeur venue de la base : toute chaîne inconnue vaut « absente ». */
export function asVisibility(value: unknown): Visibility | undefined {
  return value === 'private' || value === 'friends' || value === 'public' ? value : undefined;
}

/** Comme `asVisibility`, en gardant `null` (« Comme la catégorie »). */
export function asInheritableVisibility(value: unknown): Visibility | null | undefined {
  return value === null ? null : asVisibility(value);
}
