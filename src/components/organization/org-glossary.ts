// ═══════════════════════════════════════════════════════════════════
// Glossaire du mode entreprise (cohérence globale)
//
// « Manager », « responsable d'équipe », « admin », « propriétaire » ;
// « catégorie », « projet », « équipe » : des mots voisins,
// employés au hasard des écrans, pour des notions différentes (un RÔLE, une
// POSITION dans la pyramide, l'animation d'une équipe). Règle : un glossaire
// dans le produit, et une définition à portée de clic sur chaque rôle.
//
// Le glossaire s'ouvre du bouton d'en-tête (page) et de chaque info-bulle (`RoleTerm`).
// ═══════════════════════════════════════════════════════════════════

export const ROLE_TERMS = ['owner', 'admin', 'manager', 'teamLead', 'member'] as const;
export const OBJECT_TERMS = ['team', 'project', 'category'] as const;
export type OrgTerm = (typeof ROLE_TERMS)[number] | (typeof OBJECT_TERMS)[number];

export const termNameKey = (term: OrgTerm) => `glossary.names.${term}` as const;
/** Nom et définition : dans `orgAccount` (catalogue chargé à la demande), pas
 *  dans `org`, payé par toute visite de /entreprise (cliquet du chunk `org`). */
export const termDefKey = (term: OrgTerm) => `glossary.defs.${term}` as const;
