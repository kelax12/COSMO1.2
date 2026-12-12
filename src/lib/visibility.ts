// ═══════════════════════════════════════════════════════════════════
// Visibilité d'un élément sur le profil (mig. 270, profil social)
//
// Trois niveaux décidés par Axel : Privé, Amis (tous les amis), Public.
// Habitudes : niveau propre seul. OKR, tâches, catégories : `null` = « Comme la
// catégorie » (héritée de la plus proche catégorie parente réglée), sinon le
// réglage propre l'emporte. La frontière est `get_profile` côté serveur : ce
// fichier ne fait que nommer les valeurs.
// ═══════════════════════════════════════════════════════════════════

// Les valeurs et leur lecture vivent dans `db-contract` (chunk déjà partagé).
export { VISIBILITY_LEVELS, asInheritableVisibility, asVisibility, type Visibility } from './db-contract';
