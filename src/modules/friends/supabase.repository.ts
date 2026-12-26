// ═══════════════════════════════════════════════════════════════════
// FRIENDS MODULE - Supabase Repository Implementation
// ═══════════════════════════════════════════════════════════════════

import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth-user';
import { normalizeApiError } from '@/lib/normalizeApiError';
import { translator } from '@/i18n/useT';
import { IFriendsRepository } from './repository';
import { Friend, FriendRequestInput, ShareTaskInput, PendingFriendRequest, FriendRequestStatus, TaskShare, RelatedTaskShare, ShareListInput, SharedListGrant, TaskSnapshot } from './types';
import { warnIfTruncated } from '@/lib/pagination.warning';
import { fromJson, toJson, type ColumnsExist, type DbRow, type Verified } from '@/lib/db-contract';

// ═══════════════════════════════════════════════════════════════════
// DB ROW TYPES (snake_case - matches Supabase table schema)
// ═══════════════════════════════════════════════════════════════════

/**
 * Supabase DB row type for friends table
 */
interface FriendRow {
  id: string;
  name: string;
  email: string;
  avatar?: string | null;
  user_id?: string;
  /** auth.users.id de l'ami (rempli par accept_friend_request_v2 / migration 034).
   *  Source canonique du `userId` côté UI — utilisée pour matcher les
   *  collaborateurs (shared_tasks.friend_id) et résoudre les avatars. */
  friend_user_id?: string | null;
  created_at?: string | null;
}

/**
 * Supabase DB row type for friend_requests table
 */
interface FriendRequestRow {
  id: string;
  email: string;
  /** `FriendRequestStatus` : contrainte CHECK côté SQL, `string` au schéma. */
  status: string;
  sent_at: string | null;
  created_at?: string | null;
  sender_id?: string;
  sender_email?: string | null;
  receiver_id?: string | null;
}

// ARC-07 : une colonne renommée en base casse `tsc` ici, pas en production.
export type FriendRowContract = Verified<ColumnsExist<FriendRow, DbRow<'friends'>>>;
export type FriendRequestRowContract = Verified<ColumnsExist<FriendRequestRow, DbRow<'friend_requests'>>>;

// ═══════════════════════════════════════════════════════════════════
// REPOSITORY IMPLEMENTATION
// ═══════════════════════════════════════════════════════════════════

export class SupabaseFriendsRepository implements IFriendsRepository {
  // ═══════════════════════════════════════════════════════════════════
  // READ OPERATIONS
  // ═══════════════════════════════════════════════════════════════════

  async getAll(): Promise<Friend[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('friends')
      .select('*')
      .order('name', { ascending: true })
      .limit(200);

    if (error) throw normalizeApiError(error);
    const friends = warnIfTruncated(data || [], 200, 'friends').map(this.mapFromDb);

    // Enrich with avatar + userId from public `profiles` (auth.user_metadata
    // is private; profiles mirrors it AND exposes the friend's auth.uid by
    // email so we can correctly populate tasks.collaborators and
    // shared_tasks.friend_id with real auth.uids — required by RLS and FK.).
    if (friends.length === 0) return friends;
    const emails = friends.map(f => f.email).filter(Boolean);
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('id, email, avatar_url')
      .in('email', emails);

    const byEmail = new Map(
      (profilesData ?? []).map(p => [
        (p.email as string).toLowerCase(),
        { id: p.id as string, avatarUrl: p.avatar_url as string | null }
      ])
    );
    const enriched = friends.map(f => {
      const profile = byEmail.get(f.email.toLowerCase());
      return {
        ...f,
        // Préférer le friend_user_id canonique (déjà dans f.userId via mapFromDb),
        // puis l'id résolu via profiles en secours.
        userId: f.userId ?? profile?.id,
        avatar: profile?.avatarUrl ?? f.avatar,
      };
    });

    // Fallback résolution userId : le SELECT direct sur `profiles` peut ne rien
    // renvoyer selon le durcissement RLS (migration 022 / N12). Or `userId` DOIT
    // valoir l'auth.uid du copain — c'est exactement ce que `shareTask` écrit
    // dans `shared_tasks.friend_id`. Sans lui, l'affichage owner-side d'un
    // collaborateur retombe sur l'id de ligne `friends` et ne matche jamais le
    // partage → l'UUID brut s'affiche au lieu du pseudo. On comble les trous via
    // la même RPC SECURITY DEFINER que shareTask (résolution fiable, bypass RLS).
    const unresolved = enriched.filter(f => !f.userId && f.email);
    if (unresolved.length === 0) return enriched;
    // Résolution BATCH : un seul aller-retour RPC pour tous les emails non
    // résolus (au lieu d'un appel par ami — N+1 réseau). La RPC SECURITY
    // DEFINER renvoie (email lowercased, id) ; on indexe par email pour
    // re-mapper sur les lignes `friends` correspondantes. Cf. migration 050.
    const unresolvedEmails = [...new Set(unresolved.map(f => f.email.toLowerCase()))];
    const { data: rows } = await supabase!.rpc('resolve_profiles_by_emails', {
      p_emails: unresolvedEmails,
    });
    const uidByEmail = new Map(
      ((rows as { email: string; id: string }[] | null) ?? []).map(r => [r.email, r.id]),
    );
    return enriched.map(f =>
      f.userId ? f : { ...f, userId: uidByEmail.get(f.email.toLowerCase()) ?? f.userId },
    );
  }

  async getByEmail(email: string): Promise<Friend | null> {
    if (!supabase) throw new Error('Supabase not configured');
    // L-9 — Validate input at boundary: reject empty / oversized strings and
    // anything without an `@`. Prevents pathological inputs from reaching
    // PostgREST (DoS-by-huge-query) and surfaces caller bugs early.
    if (!email || email.length > 320 || !email.includes('@')) {
      return null;
    }
    // Exact match instead of ILIKE — the old query forwarded unescaped `%` and
    // `_` from caller input as SQL pattern wildcards (PostgREST pattern
    // injection). Emails are stored verbatim, so a lowercased `.eq` suffices.
    // Faille N4.
    const lower = email.toLowerCase();
    const { data, error } = await supabase
      .from('friends')
      .select('*')
      .eq('email', lower)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw normalizeApiError(error);
    }
    if (!data) return null;
    const friend = this.mapFromDb(data);

    // Resolve the friend's auth.uid via the `resolve_profile_by_email` RPC.
    // Direct `profiles` SELECT is restricted to own + confirmed friends after
    // migration 022 (faille N12), so we go through the SECURITY DEFINER RPC
    // which returns only the uid (no avatar/display_name) — sufficient to
    // populate tasks.collaborators / shared_tasks.friend_id.
    const { data: resolvedId } = await supabase.rpc('resolve_profile_by_email', {
      p_email: lower,
    });
    if (resolvedId) {
      friend.userId = resolvedId as string;
    }
    return friend;
  }

  async getPendingRequests(): Promise<PendingFriendRequest[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await getCurrentUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('friend_requests')
      .select('*')
      .eq('status', 'pending')
      .eq('receiver_id', user.id) // uniquement les demandes reçues
      .order('sent_at', { ascending: false });

    if (error) throw normalizeApiError(error);
    const requests = (data || []).map(this.mapRequestFromDb);
    if (requests.length === 0) return requests;

    // Enrichissement avatar/nom de l'expéditeur. La policy SELECT de `profiles`
    // (durcissement N12, migration 022) n'expose pas le profil d'un expéditeur
    // non encore ami → on passe par la RPC SECURITY DEFINER scopée aux demandes
    // qui nous sont adressées (migration 031). Best-effort : en cas d'erreur
    // (RPC pas encore déployée), on garde les demandes sans avatar.
    const { data: senders } = await supabase.rpc('get_incoming_request_senders');
    if (Array.isArray(senders) && senders.length > 0) {
      const byRequestId = new Map(
        (senders as Array<{ request_id: string; avatar_url: string | null; display_name: string | null }>)
          .map((s) => [s.request_id, s])
      );
      return requests.map((r) => {
        const s = byRequestId.get(r.id);
        return s
          ? { ...r, senderAvatar: s.avatar_url ?? undefined, senderName: s.display_name ?? undefined }
          : r;
      });
    }
    return requests;
  }

  async getSentRequests(): Promise<PendingFriendRequest[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await getCurrentUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('friend_requests')
      .select('*')
      .eq('status', 'pending')
      .eq('sender_id', user.id)
      .order('sent_at', { ascending: false });

    if (error) throw normalizeApiError(error);
    return (data || []).map(this.mapRequestFromDb);
  }

  // ═══════════════════════════════════════════════════════════════════
  // WRITE OPERATIONS
  // ═══════════════════════════════════════════════════════════════════

  async sendFriendRequest(input: FriendRequestInput): Promise<PendingFriendRequest> {
    if (!supabase) throw new Error('Supabase not configured');
    const currentUser = await getCurrentUser();
    if (!currentUser) throw new Error(translator('errors').t('friends.notAuthenticated'));

    const email = input.email.toLowerCase();

    // Anti-doublon : ne pas recréer une demande si une est déjà pending pour le
    // même couple (sender, destinataire). Sans ce garde, un double-clic ou un
    // retry réseau insère plusieurs lignes → la demande s'affiche en double
    // dans la boîte de réception et le sélecteur de collaborateurs.
    const { data: existing } = await supabase
      .from('friend_requests')
      .select('*')
      .eq('sender_id', currentUser.id)
      .eq('email', email)
      .eq('status', 'pending')
      .limit(1)
      .maybeSingle();
    if (existing) return this.mapRequestFromDb(existing);

    const { data, error } = await supabase
      .from('friend_requests')
      .insert([{
        email,
        status: 'pending',
        sent_at: new Date().toISOString(),
        sender_id: currentUser.id,
        // receiver_id sera auto-rempli par le trigger trg_set_receiver_id
      }])
      .select()
      .single();

    if (error) throw normalizeApiError(error);
    return this.mapRequestFromDb(data);
  }

  async acceptFriendRequest(requestId: string): Promise<Friend> {
    if (!supabase) throw new Error('Supabase not configured');

    // RPC v2 (migration 023, faille RACE-5) retourne directement la ligne
    // friends créée. L'ancien code faisait un SELECT ORDER BY created_at
    // DESC LIMIT 1 derrière le RPC v1 — race si deux acceptations
    // concurrentes : on récupérait potentiellement le mauvais friend.
    const { data, error } = await supabase.rpc('accept_friend_request_v2', {
      request_id: requestId,
    });
    if (error) throw normalizeApiError(error);
    return this.mapFromDb(data as FriendRow);
  }

  async rejectFriendRequest(requestId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const { error } = await supabase
      .from('friend_requests')
      .update({ status: 'rejected' })
      .eq('id', requestId);

    if (error) throw normalizeApiError(error);
  }

  /**
   * L'expéditeur retire sa propre demande — par un DELETE.
   *
   * Deux impasses écartées ici, dans l'ordre où elles se présentent :
   *
   *  1. `rejectFriendRequest` (statut 'rejected') est RÉSERVÉ au destinataire
   *     par le WITH CHECK de `friend_requests_update_sender_or_receiver`
   *     (mig. 049). Un expéditeur qui l'appelait partait en violation RLS.
   *  2. Le statut 'cancelled' que cette policy autorise pourtant à
   *     l'expéditeur n'existe PAS dans la contrainte de la table :
   *     `friend_requests_status_check` ne connaît que
   *     pending / accepted / rejected. L'écrire viole la contrainte CHECK.
   *     La policy décrit donc un état que la table refuse — c'est cette
   *     contradiction qui laissait la demande collée dans la liste.
   *
   * Le DELETE, lui, est explicitement autorisé par la policy « Users can
   * delete own requests » (USING auth.uid() = sender_id) et ne laisse aucune
   * ligne morte derrière lui.
   */
  async cancelFriendRequest(requestId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await getCurrentUser();
    if (!user) throw new Error(translator('errors').t('friends.notAuthenticated'));
    const { error } = await supabase
      .from('friend_requests')
      .delete()
      .eq('id', requestId)
      .eq('sender_id', user.id); // defense-in-depth : la RLS scope déjà

    if (error) throw normalizeApiError(error);
  }

  async removeFriend(id: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    // The friends table stores TWO rows per friendship (receiver→sender and
    // sender→receiver) inserted by `accept_friend_request`. The previous
    // implementation deleted the caller's row then attempted a cross-user
    // delete via RLS — which the DELETE policy `auth.uid()=user_id` rejected,
    // making the reciprocal cleanup a silent no-op. The ex-friend kept seeing
    // the caller. Faille N13.
    //
    // Fix: RPC `remove_friendship` SECURITY DEFINER (migration 022) deletes
    // both sides atomically after verifying the caller owns the row.
    const { error } = await supabase.rpc('remove_friendship', {
      p_friend_row_id: id,
    });
    if (error) throw normalizeApiError(error);
  }

  // ═══════════════════════════════════════════════════════════════════
  // TASK SHARING OPERATIONS
  // ═══════════════════════════════════════════════════════════════════

  async shareTask(input: ShareTaskInput): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');

    // Convention DB (migration fix_task_sharing_unified) :
    //   shared_tasks.friend_id = auth.users.id du destinataire
    //   shared_tasks.shared_by = auth.users.id du partageur (= caller)
    // Le FK shared_tasks.friend_id → auth.users(id) interdit toute autre
    // valeur (notamment friends.id). On résout donc l'auth.uid canonique
    // via la table profiles, par email.
    let friendUserId = input.friendId;
    if (input.friendEmail) {
      // Go through SECURITY DEFINER RPC instead of direct SELECT on profiles —
      // the restricted policy (faille N12, migration 022) only exposes the
      // profile to confirmed friends. The RPC returns only the uid (no PII).
      const { data: resolvedId } = await supabase.rpc('resolve_profile_by_email', {
        p_email: input.friendEmail.toLowerCase(),
      });
      if (resolvedId) friendUserId = resolvedId as string;
    }

    const user = await getCurrentUser();
    if (!user) throw new Error(translator('errors').t('friends.notAuthenticated'));

    const { error } = await supabase
      .from('shared_tasks')
      .upsert(
        [{
          task_id: input.taskId,
          friend_id: friendUserId,
          shared_by: user.id,
          role: input.role || 'viewer',
        }],
        { onConflict: 'task_id,friend_id' },
      );

    if (error) {
      const code = (error as { code?: string }).code;
      if (code === '23503') {
        // FK violation : friend_id n'existe pas dans auth.users — le copain
        // n'est pas inscrit ou son profil n'a pas été résolu.
        throw new Error(translator('errors').t('friends.taskRecipientNotRegistered'));
      }
      if (code === '42501') {
        // RLS WITH CHECK : la policy shared_tasks_insert (migration 036) exige
        // SOIT une amitié confirmée, SOIT une demande d'ami `pending` envoyée à
        // ce destinataire. Si elle échoue, aucune des deux n'existe.
        throw new Error(translator('errors').t('friends.taskNeedsFriendRequest'));
      }
      throw normalizeApiError(error);
    }
  }

  async unshareTask(taskId: string, friendId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const { error } = await supabase
      .from('shared_tasks')
      .delete()
      .eq('task_id', taskId)
      .eq('friend_id', friendId);

    if (error) throw normalizeApiError(error);
  }

  // ═══════════════════════════════════════════════════════════════════
  // TASK SHARING — READ MODEL (owner side)
  // ═══════════════════════════════════════════════════════════════════

  async getTaskShares(taskId: string): Promise<TaskShare[]> {
    if (!supabase) throw new Error('Supabase not configured');
    // RLS `shared_tasks_select` lets the owner (shared_by) read these rows.
    const { data, error } = await supabase
      .from('shared_tasks')
      .select('task_id, friend_id, role, accepted_at')
      .eq('task_id', taskId);
    if (error) throw normalizeApiError(error);
    return (data || []).map((r) => ({
      taskId: r.task_id as string,
      friendId: r.friend_id as string,
      role: ((r.role as string) === 'editor' ? 'editor' : 'viewer'),
      accepted: r.accepted_at != null,
    }));
  }

  async acceptSharedTask(taskId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const { error } = await supabase.rpc('accept_shared_task', { p_task_id: taskId });
    if (error) throw normalizeApiError(error);
  }

  async getMyTaskShares(): Promise<TaskShare[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await getCurrentUser();
    if (!user) return [];
    const { data, error } = await supabase
      .from('shared_tasks')
      .select('task_id, friend_id, role')
      .eq('shared_by', user.id)
      .limit(500);
    if (error) throw normalizeApiError(error);
    return (data || []).map((r) => ({
      taskId: r.task_id as string,
      friendId: r.friend_id as string,
      role: ((r.role as string) === 'editor' ? 'editor' : 'viewer'),
    }));
  }

  async getRelatedTaskShares(): Promise<RelatedTaskShare[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await getCurrentUser();
    if (!user) return [];
    // Policy `shared_tasks_select` : auth.uid() = shared_by OR = friend_id.
    // user.id provient de auth.getUser() (uid de confiance, pas un input client)
    // → interpolation sûre dans le filtre .or().
    const { data, error } = await supabase
      .from('shared_tasks')
      .select('task_id, shared_by, friend_id, role, accepted_at')
      .or(`shared_by.eq.${user.id},friend_id.eq.${user.id}`)
      .limit(500);
    if (error) throw normalizeApiError(error);
    return (data || []).map((r) => ({
      taskId: r.task_id as string,
      sharedBy: r.shared_by as string,
      friendId: r.friend_id as string,
      role: ((r.role as string) === 'editor' ? 'editor' : 'viewer'),
      accepted: r.accepted_at != null,
    }));
  }

  // ═══════════════════════════════════════════════════════════════════
  // LIST SHARING OPERATIONS (copy-on-accept)
  // ═══════════════════════════════════════════════════════════════════

  async shareList(input: ShareListInput): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');

    // Résolution de l'auth.uid canonique du destinataire (même logique que
    // shareTask) via la RPC SECURITY DEFINER, par email.
    let friendUserId = input.friendId;
    if (input.friendEmail) {
      const { data: resolvedId } = await supabase.rpc('resolve_profile_by_email', {
        p_email: input.friendEmail.toLowerCase(),
      });
      if (resolvedId) friendUserId = resolvedId as string;
    }

    const user = await getCurrentUser();
    if (!user) throw new Error(translator('errors').t('friends.notAuthenticated'));

    const { error } = await supabase
      .from('shared_lists')
      .insert([{
        shared_by: user.id,
        friend_id: friendUserId,
        name: input.name,
        color: input.color,
        tasks: toJson(input.tasks),
      }]);

    if (error) {
      const code = (error as { code?: string }).code;
      if (code === '23503') {
        throw new Error(translator('errors').t('friends.listRecipientNotRegistered'));
      }
      if (code === '42501') {
        throw new Error(translator('errors').t('friends.listNeedsFriendRequest'));
      }
      throw normalizeApiError(error);
    }
  }

  async getIncomingSharedLists(): Promise<SharedListGrant[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await getCurrentUser();
    if (!user) return [];
    // RLS `shared_lists_select` : friend_id = auth.uid(). Non acceptées seulement.
    const { data, error } = await supabase
      .from('shared_lists')
      .select('id, shared_by, name, color, tasks, accepted_at')
      .eq('friend_id', user.id)
      .is('accepted_at', null)
      .limit(200);
    if (error) throw normalizeApiError(error);
    return (data || []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      color: (r.color as string) || 'blue',
      tasks: fromJson<TaskSnapshot[] | null>(r.tasks) || [],
      sharedBy: r.shared_by as string,
      friendId: user.id,
      accepted: false,
    }));
  }

  async acceptSharedList(grantId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await getCurrentUser();
    if (!user) throw new Error(translator('errors').t('friends.notAuthenticated'));
    // RLS `shared_lists_update` : le destinataire (friend_id) pose accepted_at.
    const { error } = await supabase
      .from('shared_lists')
      .update({ accepted_at: new Date().toISOString() })
      .eq('id', grantId)
      .eq('friend_id', user.id);
    if (error) throw normalizeApiError(error);
  }

  async refuseSharedList(grantId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    // RLS `shared_lists_delete` : shared_by OR friend_id.
    const { error } = await supabase
      .from('shared_lists')
      .delete()
      .eq('id', grantId);
    if (error) throw normalizeApiError(error);
  }

  // ═══════════════════════════════════════════════════════════════════
  // MAPPING (snake_case <-> camelCase)
  // ═══════════════════════════════════════════════════════════════════

  private mapFromDb(row: FriendRow): Friend {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      // « 👤 » est la valeur par défaut de la colonne, pas un choix : sans photo, on montre les initiales.
      avatar: row.avatar && row.avatar !== '👤' ? row.avatar : undefined,
      // `friend_user_id` = auth.uid de l'ami (canonique). Sert à matcher les
      // collaborateurs et résoudre les avatars sans dépendre uniquement de
      // l'enrichissement `profiles` (qui peut être bloqué par la RLS).
      userId: row.friend_user_id ?? undefined,
    };
  }

  private mapRequestFromDb(row: FriendRequestRow): PendingFriendRequest {
    return {
      id: row.id,
      email: row.email,
      status: row.status as FriendRequestStatus,
      sentAt: row.sent_at ?? row.created_at ?? '',
      senderId: row.sender_id,
      senderEmail: row.sender_email ?? undefined,
      receiverId: row.receiver_id ?? undefined,
    };
  }
}
