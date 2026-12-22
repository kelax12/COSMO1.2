// TEAM-PROJECTS · Décision du validateur désigné, accès Supabase (mig. 282).
// La policy UPDATE ne connaît pas le validateur : cette RPC est son seul chemin.
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { normalizeApiError } from '@/lib/normalizeApiError';
import { isMissingFromSchema } from './schema-missing';

// Fonction absente de `database.types.ts` : client sans schéma, à retirer dès
// que les types la portent.
const decide = (taskId: string | null, accept: boolean | null) => {
  if (!supabase) throw new Error('Supabase not configured');
  return (supabase as unknown as SupabaseClient).rpc('decide_team_task_review', { p_task: taskId, p_accept: accept });
};

/** Sonde sans effet (`p_task` NULL) : `false` tant que la mig. 282 n'est pas appliquée. */
export async function canDecideAsValidator(): Promise<boolean> {
  const { error } = await decide(null, null);
  if (isMissingFromSchema(error)) return false;
  if (error) throw normalizeApiError(error);
  return true;
}

export async function decideTaskReview(taskId: string, accept: boolean): Promise<void> {
  const { error } = await decide(taskId, accept);
  if (error) throw normalizeApiError(error);
}
