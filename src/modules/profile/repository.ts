// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Interface du repository (contrat des deux implémentations)
// ═══════════════════════════════════════════════════════════════════
//
// Démo : `local.repository.ts`, seed : `local.seed.ts`, production :
// `supabase.repository.ts`. Signalement et console admin : production seule
// (pas de second compte en démo), la démo lève `demo_unavailable`.

import type {
  Profile,
  ProfileLookup,
  ProfilePreferences,
  ProfileReportReason,
  SetItemVisibilityInput,
  UpdateMyProfileInput,
} from './types';

export interface IProfileRepository {
  /** `null` : pseudo inconnu, profil masqué, ou id d'un non-ami (404 pour tous). */
  getProfile(lookup: ProfileLookup): Promise<Profile | null>;
  /** Pseudo et interrupteur « Profil public ». Nom et avatar : parcours existants (Paramètres). */
  updateMyProfile(input: UpdateMyProfileInput): Promise<void>;
  setPreferences(patch: Partial<ProfilePreferences>): Promise<void>;
  setItemVisibility(input: SetItemVisibilityInput): Promise<void>;
  /** Proposition préremplie de la fenêtre « Choisis ton pseudo ». */
  suggestUsername(): Promise<string | null>;
  sendFriendRequestByUsername(username: string): Promise<void>;
  reportProfile(username: string, reason: ProfileReportReason): Promise<void>;
}
