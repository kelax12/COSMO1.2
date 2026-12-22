// TEAM-ATTACHMENTS : implémentation Supabase (mig. 285). La RLS filtre et juge ;
// l'auteur est posé par la base, jamais envoyé.
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { requireCurrentUserId } from '@/lib/auth-user';
import { makeApiError, normalizeApiError } from '@/lib/normalizeApiError';
import { isMissingFromSchema } from '@/modules/team-projects/schema-missing';
import type { ITeamLinksRepository } from './repository';
import type { AddLinkInput, LinkParent, TeamLink } from './types';

// La mig. 285 n'est pas dans `src/generated/database.types.ts` : client sans
// schéma, à retirer (et `DbRow<'team_attachments'>` à poser) une fois régénéré.
const client = (): SupabaseClient => {
  if (!supabase) throw new Error('Supabase not configured');
  return supabase as unknown as SupabaseClient;
};

interface LinkRow {
  id: string;
  org_id: string;
  task_id: string | null;
  project_id: string | null;
  author_id: string | null;
  title: string | null;
  url: string;
  created_at: string;
}

const TABLE = 'team_attachments';
const COLUMNS = 'id, org_id, task_id, project_id, author_id, title, url, created_at';
const PAGE = 1000;

const parentColumn = (parent: LinkParent) => (parent.kind === 'task' ? 'task_id' : 'project_id');

const mapFromDb = (r: LinkRow): TeamLink => ({
  id: r.id, orgId: r.org_id, taskId: r.task_id, projectId: r.project_id,
  authorId: r.author_id, title: r.title, url: r.url, createdAt: r.created_at,
});

export class SupabaseTeamLinksRepository implements ITeamLinksRepository {
  async getLinks(parent: LinkParent): Promise<TeamLink[] | null> {
    const { data, error } = await client().from(TABLE).select(COLUMNS)
      .eq(parentColumn(parent), parent.id).order('created_at').order('id');
    if (isMissingFromSchema(error)) return null;
    if (error) throw normalizeApiError(error);
    return ((data ?? []) as LinkRow[]).map(mapFromDb);
  }

  // La RLS laisse lire les liens des autres : le filtre sur soi vit ici.
  async getMyLinks(): Promise<TeamLink[]> {
    const userId = await requireCurrentUserId();
    const mine: TeamLink[] = [];
    for (;;) {
      const { data, error } = await client().from(TABLE).select(COLUMNS)
        .eq('author_id', userId).order('created_at').order('id').range(mine.length, mine.length + PAGE - 1);
      if (isMissingFromSchema(error)) return [];
      if (error) throw normalizeApiError(error);
      const rows = (data ?? []) as LinkRow[];
      mine.push(...rows.map(mapFromDb));
      if (rows.length < PAGE) return mine;
    }
  }

  async addLink({ orgId, parent, url, title }: AddLinkInput): Promise<TeamLink> {
    const { data, error } = await client().from(TABLE)
      .insert({ org_id: orgId, [parentColumn(parent)]: parent.id, url, title }).select(COLUMNS).single();
    if (error) throw normalizeApiError(error);
    return mapFromDb(data as LinkRow);
  }

  async removeLink(id: string): Promise<void> {
    // Sans session, la RLS répondrait « 0 ligne » : on lirait « déjà parti ».
    await requireCurrentUserId();
    const { data, error } = await client().from(TABLE).delete().eq('id', id).select('id');
    if (error) throw normalizeApiError(error);
    if (data && data.length > 0) return;
    // Refusé par la RLS ou déjà retiré : 0 ligne et aucune erreur dans les deux cas.
    const { data: left, error: readError } = await client().from(TABLE).select('id').eq('id', id);
    if (readError) throw normalizeApiError(readError);
    throw makeApiError(left && left.length > 0 ? 'not_allowed' : 'not_found');
  }
}
