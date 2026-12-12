// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Constants
// ═══════════════════════════════════════════════════════════════════

import type { ProfileLookup } from './types';

/** Démo : pseudo, interrupteur et préférences du compte démo. */
export const PROFILE_STORAGE_KEY = 'cosmo_profile';
/** Démo : visibilité des habitudes (`get_my_habits` ne la porte pas, même en démo on la range à part). */
export const PROFILE_HABIT_VISIBILITY_KEY = 'cosmo_profile_habit_visibility';

/** Fenêtre de la grille du temps travaillé : 26 semaines (décision d'Axel). */
export const WORK_TIME_DAYS = 182;

const lookupKey = (lookup: ProfileLookup) =>
  'username' in lookup ? `@${lookup.username.toLowerCase()}` : `id:${lookup.userId}`;

export const profileKeys = {
  all: ['profile'] as const,
  detail: (lookup: ProfileLookup) => [...profileKeys.all, 'detail', lookupKey(lookup)] as const,
  suggestion: () => [...profileKeys.all, 'suggestion'] as const,
};
