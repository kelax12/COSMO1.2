// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Implémentation Supabase (mig. 270)
//
// Lecture d'un profil : RPC `get_profile` SEULE (anon compris). Elle décide qui
// voit quoi ; ce fichier ne filtre rien. Écritures : la ligne `profiles` du
// propriétaire (GRANT par colonne) et la colonne `visibility` d'un élément
// (RLS UPDATE du propriétaire ; trigger `tasks_visibility_owner_only`).
// ═══════════════════════════════════════════════════════════════════

import { supabase } from '@/lib/supabase';
import { requireCurrentUserId } from '@/lib/auth-user';
import { makeApiError, normalizeApiError } from '@/lib/normalizeApiError';
import { getLocalDateString } from '@/lib/workTimeCalculator';
import type { IProfileRepository } from './repository';
import type {
  Profile,
  ProfileLookup,
  ProfilePreferences,
  ProfileReportReason,
  SetItemVisibilityInput,
  UpdateMyProfileInput,
} from './types';
import { mapPreferencesToDb, mapProfileFromRpc } from './mappers';
import { normalizeUsername } from './username';

/** Doublon de pseudo : l'index unique `profiles_username_key` lève 23505. */
function usernameError(error: { code?: string; message?: string }) {
  if (error.code === '23505' && (error.message ?? '').includes('profiles_username_key')) {
    return makeApiError('username_taken', error.message);
  }
  return normalizeApiError(error);
}

export class SupabaseProfileRepository implements IProfileRepository {
  async getProfile(lookup: ProfileLookup): Promise<Profile | null> {
    const { data, error } = await supabase.rpc('get_profile', {
      ...('username' in lookup ? { p_username: lookup.username } : { p_user: lookup.userId }),
      // Jour local du lecteur : la RPC le borne à ±1 jour du jour serveur.
      p_today: getLocalDateString(new Date()),
    });
    if (error) throw normalizeApiError(error);
    return mapProfileFromRpc(data);
  }

  async updateMyProfile(input: UpdateMyProfileInput): Promise<void> {
    const patch: { username?: string; public_profile?: boolean; display_name?: string } = {};
    if (input.username !== undefined) patch.username = normalizeUsername(input.username);
    if (input.publicProfile !== undefined) patch.public_profile = input.publicProfile;
    if (input.displayName !== undefined) {
      // Même chemin que les Paramètres (métadonnée du compte, lue par
      // `useAuth`), plus la colonne du profil : le trigger de la mig. 032 ne
      // comble que les trous et n'écraserait pas un nom déjà posé.
      const name = input.displayName.trim();
      if (!name) throw makeApiError('invalid_input');
      const { error: authError } = await supabase.auth.updateUser({ data: { name } });
      if (authError) throw normalizeApiError(authError);
      patch.display_name = name;
    }
    if (Object.keys(patch).length === 0) return;
    const userId = await requireCurrentUserId();
    const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
    if (error) throw usernameError(error);
  }

  async setPreferences(patch: Partial<ProfilePreferences>): Promise<void> {
    const row = mapPreferencesToDb(patch);
    if (Object.keys(row).length === 0) return;
    const userId = await requireCurrentUserId();
    const { error } = await supabase.from('profiles').update(row).eq('id', userId);
    if (error) throw normalizeApiError(error);
  }

  async setItemVisibility({ kind, id, visibility }: SetItemVisibilityInput): Promise<void> {
    let result;
    switch (kind) {
      case 'habit':
        if (visibility === null) throw makeApiError('invalid_input');
        result = await supabase.from('habits').update({ visibility }).eq('id', id);
        break;
      case 'okr':
        result = await supabase.from('okrs').update({ visibility }).eq('id', id);
        break;
      case 'task':
        result = await supabase.from('tasks').update({ visibility }).eq('id', id);
        break;
      case 'category':
        result = await supabase.from('categories').update({ visibility }).eq('id', id);
        break;
    }
    if (result.error) throw normalizeApiError(result.error);
  }

  async suggestUsername(): Promise<string | null> {
    const { data, error } = await supabase.rpc('suggest_my_username');
    if (error) throw normalizeApiError(error);
    return typeof data === 'string' ? data : null;
  }

  async sendFriendRequestByUsername(username: string): Promise<void> {
    const { error } = await supabase.rpc('send_friend_request_by_username', {
      p_username: normalizeUsername(username),
    });
    if (error) throw normalizeApiError(error);
  }

  async reportProfile(username: string, reason: ProfileReportReason): Promise<void> {
    const { error } = await supabase.rpc('report_profile', {
      p_username: normalizeUsername(username),
      p_reason: reason,
    });
    if (error) throw normalizeApiError(error);
  }
}
