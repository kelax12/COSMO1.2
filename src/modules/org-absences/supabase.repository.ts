// ORG-ABSENCES : implémentation Supabase (mig. 275). Lecture filtrée par la
// RLS, écriture par `save_org_absence` (absence et relais dans une transaction).
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { requireCurrentUserId } from '@/lib/auth-user';
import { makeApiError, normalizeApiError } from '@/lib/normalizeApiError';
import type { IOrgAbsencesRepository } from './repository';
import type { OrgAbsence, SaveAbsenceInput } from './types';

// La mig. 275 n'est pas encore dans `src/generated/database.types.ts`, qui se
// régénère depuis une base vierge : ce dépôt lit donc le client sans schéma.
// À retirer (et `DbRow<'org_absences'>` à poser) dès que les types la portent.
const client = (): SupabaseClient => {
  if (!supabase) throw new Error('Supabase not configured');
  return supabase as unknown as SupabaseClient;
};

interface AbsenceRow {
  id: string;
  org_id: string;
  user_id: string;
  start_day: string;
  end_day: string;
  cover_requested_at: string | null;
}

const COLUMNS = 'id, org_id, user_id, start_day, end_day, cover_requested_at';
/** Purge à 30 jours : une organisation n'approche jamais cette borne. */
const LIMIT = 2000;

const mapFromDb = (r: AbsenceRow): OrgAbsence => ({
  id: r.id, orgId: r.org_id, userId: r.user_id, startDay: r.start_day, endDay: r.end_day,
  coverRequestedAt: r.cover_requested_at,
});

export class SupabaseOrgAbsencesRepository implements IOrgAbsencesRepository {
  async getAbsences(orgId: string): Promise<OrgAbsence[]> {
    const { data, error } = await client().from('org_absences').select(COLUMNS)
      .eq('org_id', orgId).order('start_day').limit(LIMIT);
    if (error) throw normalizeApiError(error);
    return ((data ?? []) as AbsenceRow[]).map(mapFromDb);
  }

  // La RLS laisse lire les dates des collègues : le filtre sur soi vit ici.
  async getMyAbsences(): Promise<OrgAbsence[]> {
    const userId = await requireCurrentUserId();
    const { data, error } = await client().from('org_absences').select(COLUMNS)
      .eq('user_id', userId).order('start_day').limit(LIMIT);
    if (error) throw normalizeApiError(error);
    return ((data ?? []) as AbsenceRow[]).map(mapFromDb);
  }

  async saveAbsence(orgId: string, input: SaveAbsenceInput): Promise<string> {
    const { data, error } = await client().rpc('save_org_absence', {
      p_org: orgId,
      p_user: input.userId,
      p_start: input.startDay,
      p_end: input.endDay,
      p_absence: input.saved?.id ?? null,
      p_changes: input.changes,
      p_request_cover: input.requestCover,
      p_expected_start: input.saved?.startDay ?? null,
      p_expected_end: input.saved?.endDay ?? null,
      p_expected_request: input.saved?.coverRequestedAt ?? null,
    });
    if (error) throw normalizeApiError(error);
    return data as string;
  }

  async deleteAbsence(absenceId: string): Promise<void> {
    const { data, error } = await client().from('org_absences').delete().eq('id', absenceId).select('id');
    if (error) throw normalizeApiError(error);
    if (data && data.length > 0) return;
    // Refusée par la RLS ou déjà supprimée : 0 ligne et aucune erreur dans les deux cas.
    const { data: left, error: readError } = await client().from('org_absences').select('id').eq('id', absenceId);
    if (readError) throw normalizeApiError(readError);
    throw makeApiError(left && left.length > 0 ? 'not_allowed' : 'not_found');
  }
}
