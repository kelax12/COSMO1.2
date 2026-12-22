// TEAM-PROJECTS · Chat d'un projet : dépôt Supabase (mig. 220). Interface : `messages.repository.ts`.
//
// Le rôle affiché derrière le nom se lit dans les membres du projet, il n'est
// pas copié dans le message.

import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { getCurrentUserId } from '@/lib/auth-user';
import { makeApiError, normalizeApiError } from '@/lib/normalizeApiError';
import { PROJECT_MESSAGE_MAX } from './constants';
import { isMissingFromSchema } from './schema-missing';
import type { IProjectMessagesRepository, TeamProjectMessage } from './messages.repository';

/** Les derniers messages seulement : un fil de projet ne se relit pas en entier. */
const MESSAGES_LIMIT = 200;

// Fonctions de la mig. 274, absentes de `database.types.ts` : client sans
// schéma, à retirer dès que les types les portent.
const untyped = (): SupabaseClient => {
  if (!supabase) throw new Error('Supabase not configured');
  return supabase as unknown as SupabaseClient;
};

interface MessageRow {
  id: string;
  project_id: string;
  author_id: string | null;
  body: string;
  created_at: string;
}

const fromRow = (r: MessageRow): TeamProjectMessage => ({
  id: r.id, projectId: r.project_id, authorId: r.author_id, body: r.body, createdAt: r.created_at,
});

export class SupabaseProjectMessagesRepository implements IProjectMessagesRepository {
  async getProjectMessages(projectId: string): Promise<TeamProjectMessage[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('team_project_messages')
      .select('id, project_id, author_id, body, created_at')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false })
      .limit(MESSAGES_LIMIT);
    if (error) throw normalizeApiError(error);
    return ((data ?? []) as MessageRow[]).map(fromRow).reverse();
  }

  async addProjectMessage(orgId: string, projectId: string, body: string): Promise<TeamProjectMessage> {
    const text = body.trim().slice(0, PROJECT_MESSAGE_MAX);
    if (!text) throw makeApiError('empty_message');
    if (!supabase) throw new Error('Supabase not configured');
    const uid = await getCurrentUserId();
    // Whitelist : `author_id` est vérifié par la policy INSERT (= auth.uid()).
    const { data, error } = await supabase
      .from('team_project_messages')
      .insert({ project_id: projectId, org_id: orgId, author_id: uid, body: text })
      .select('id, project_id, author_id, body, created_at')
      .single();
    if (error) throw normalizeApiError(error);
    return fromRow(data as MessageRow);
  }

  async deleteProjectMessage(id: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const { error } = await supabase.from('team_project_messages').delete().eq('id', id);
    if (error) throw normalizeApiError(error);
  }

  async getUnreadCount(projectId: string): Promise<number | null> {
    const { data, error } = await untyped().rpc('team_project_unread_count', { p_project: projectId });
    if (isMissingFromSchema(error)) return null;
    if (error) throw normalizeApiError(error);
    return Number(data ?? 0);
  }

  async markRead(projectId: string, upTo: string): Promise<void> {
    const { error } = await untyped().rpc('mark_team_project_read', { p_project: projectId, p_upto: upTo });
    if (error) throw normalizeApiError(error);
  }
}
