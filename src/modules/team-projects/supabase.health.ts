// TEAM-PROJECTS · Historique des points de santé d'un projet, accès Supabase
// (mig. 274). Lecture seule : chaque point est écrit par la base quand
// `updateProject` écrit la santé.
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { normalizeApiError } from '@/lib/normalizeApiError';
import { isMissingFromSchema } from './schema-missing';
import type { TeamProjectHealth, TeamProjectHealthPoint } from './types';

/** Les plus récents : la frise ne montre que quelques semaines. */
const POINTS_LIMIT = 100;

interface PointRow {
  id: string;
  project_id: string;
  health: TeamProjectHealth;
  note: string | null;
  author_id: string | null;
  created_at: string;
}

/** Du plus récent au plus ancien ; `null` tant que la mig. 274 n'est pas appliquée. */
export async function getProjectHealthPoints(projectId: string): Promise<TeamProjectHealthPoint[] | null> {
  if (!supabase) throw new Error('Supabase not configured');
  // Table absente de `database.types.ts` : client sans schéma, à retirer dès
  // que les types la portent.
  const { data, error } = await (supabase as unknown as SupabaseClient)
    .from('team_project_health_points')
    .select('id, project_id, health, note, author_id, created_at')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(POINTS_LIMIT);
  if (isMissingFromSchema(error)) return null;
  if (error) throw normalizeApiError(error);
  return ((data ?? []) as PointRow[]).map((r) => ({
    id: r.id, projectId: r.project_id, health: r.health, note: r.note, authorId: r.author_id, createdAt: r.created_at,
  }));
}
