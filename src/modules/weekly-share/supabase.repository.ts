// Production : table `weekly_shares` (RLS propriétaire seul), lecture publique
// par la RPC `get_public_weekly_share` (mig. 268), image dans le bucket public
// `weekly-share` sous `<jeton>.png`.
import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth-user';
import { makeApiError, normalizeApiError } from '@/lib/normalizeApiError';
import { asInsert, fromJson, toJson, type DbRow, type Json } from '@/lib/db-contract';
import type { IWeeklyShareRepository } from './repository';
import type { PublicWeeklyShare, PublishWeeklyShareInput, WeeklyShareSettings, WeeklySnapshot } from './types';
import { WEEKLY_SHARE_BUCKET } from './constants';
import { isValidShareToken, sanitizeDisplayName, sanitizeSnapshot } from './report';

type WeeklyShareRow = Pick<
  DbRow<'weekly_shares'>,
  'token' | 'enabled' | 'indexable' | 'display_name' | 'week_start' | 'snapshot' | 'has_image' | 'updated_at'
>;

const COLUMNS = 'token, enabled, indexable, display_name, week_start, snapshot, has_image, updated_at';

const imagePath = (token: string) => `${token}.png`;

function imageUrl(token: string, hasImage: boolean, version?: string): string | null {
  if (!hasImage) return null;
  const { data } = supabase.storage.from(WEEKLY_SHARE_BUCKET).getPublicUrl(imagePath(token));
  return version ? `${data.publicUrl}?v=${encodeURIComponent(version)}` : data.publicUrl;
}

// Revalidé à chaque lecture : la base ne borne que la taille (voir sanitizeSnapshot).
function asSnapshot(value: Json | null | undefined): WeeklySnapshot | null {
  return sanitizeSnapshot(fromJson<unknown>(value ?? null));
}

function toSettings(row: WeeklyShareRow): WeeklyShareSettings {
  return {
    token: row.token,
    enabled: row.enabled,
    indexable: row.indexable,
    displayName: row.display_name,
    weekStart: row.week_start,
    snapshot: asSnapshot(row.snapshot),
    imageUrl: imageUrl(row.token, row.has_image, row.updated_at),
  };
}

interface PublicShareRpc {
  display_name: string | null;
  week_start: string | null;
  snapshot: Json;
  indexable: boolean;
  has_image: boolean;
}

export class SupabaseWeeklyShareRepository implements IWeeklyShareRepository {
  async getMine(): Promise<WeeklyShareSettings | null> {
    const { data, error } = await supabase.from('weekly_shares').select(COLUMNS).maybeSingle();
    if (error) throw normalizeApiError(error);
    return data ? toSettings(data) : null;
  }

  async publish(input: PublishWeeklyShareInput): Promise<WeeklyShareSettings> {
    const user = await getCurrentUser();
    if (!user) throw makeApiError('not_authenticated');

    // Upsert sans `token` : la base le tire à la création et le garde ensuite.
    const { data, error } = await supabase
      .from('weekly_shares')
      .upsert(
        asInsert<'weekly_shares'>({
          user_id: user.id,
          enabled: true,
          indexable: input.indexable,
          display_name: sanitizeDisplayName(input.displayName),
          week_start: input.snapshot.weekStart,
          snapshot: toJson(input.snapshot),
          has_image: false,
          updated_at: new Date().toISOString(),
        }),
        { onConflict: 'user_id' },
      )
      .select(COLUMNS)
      .single();
    if (error) throw normalizeApiError(error);
    let row: WeeklyShareRow = data;

    if (input.image) {
      const { error: uploadError } = await supabase.storage
        .from(WEEKLY_SHARE_BUCKET)
        .upload(imagePath(row.token), input.image, { contentType: 'image/png', upsert: true, cacheControl: '300' });
      // Une image refusée ne bloque pas le partage : la page s'affiche sans elle.
      if (!uploadError) {
        const { data: updated, error: updateError } = await supabase
          .from('weekly_shares')
          .update({ has_image: true })
          .eq('user_id', user.id)
          .select(COLUMNS)
          .single();
        if (updateError) throw normalizeApiError(updateError);
        row = updated;
      }
    }
    return toSettings(row);
  }

  async revoke(): Promise<void> {
    const mine = await this.getMine();
    if (!mine) return;
    // L'image d'abord, tant que le jeton actuel l'autorise (policies SELECT et
    // DELETE, mig. 268 et 269). Un échec ARRÊTE la révocation : après elle, le
    // nouveau jeton n'autorise plus à effacer l'ancienne image, qui resterait
    // publique à son URL. Le lien reste actif, l'utilisateur réessaie.
    const { error: removeError } = await supabase.storage.from(WEEKLY_SHARE_BUCKET).remove([imagePath(mine.token)]);
    if (removeError) throw normalizeApiError(removeError);
    const { error } = await supabase.rpc('revoke_weekly_share');
    if (error) throw normalizeApiError(error);
  }

  async getPublic(token: string): Promise<PublicWeeklyShare | null> {
    if (!isValidShareToken(token)) return null;
    const { data, error } = await supabase.rpc('get_public_weekly_share', { p_token: token });
    if (error) throw normalizeApiError(error);
    const r = fromJson<PublicShareRpc | null>(data ?? null);
    const snapshot = r ? asSnapshot(r.snapshot) : null;
    if (!r || !snapshot) return null;
    return {
      displayName: sanitizeDisplayName(r.display_name),
      weekStart: r.week_start,
      snapshot,
      // L'activité de la RPC est lue sur le JSON brut : on retient celle de l'instantané revalidé.
      indexable: r.indexable === true && snapshot.activity > 0,
      imageUrl: imageUrl(token, r.has_image, r.week_start ?? undefined),
    };
  }
}
