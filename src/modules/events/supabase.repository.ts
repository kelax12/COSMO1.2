// ═══════════════════════════════════════════════════════════════════
// EVENTS MODULE - Supabase Repository Implementation
// ═══════════════════════════════════════════════════════════════════

import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth-user';
import { makeApiError, normalizeApiError } from '@/lib/normalizeApiError';
import { IEventsRepository } from './repository';
import { BusySlot, CalendarEvent, CreateEventInput, UpdateEventInput, EventFilters } from './types';
import { mapEventFromDb, mapEventToDb } from './mappers';
import { PaginationParams, PaginatedResult, DEFAULT_PAGE_SIZE, assertValidCursor } from '@/lib/pagination.types';
import { fetchAllByCursor, fetchAllPages, PAGE_SIZE } from '@/lib/fetch-all-pages';

/** Lecture de fenêtre : sans plafond (V14.2), cf. getWindow. */
const UNCAPPED = Number.POSITIVE_INFINITY;
import { buildWindowOrFilter } from './window';
import type { CreateOptions } from '@/lib/restore-id';
import { withOccurrence } from '@/lib/timezone';
import { asInsert } from '@/lib/db-contract';

export class SupabaseEventsRepository implements IEventsRepository {
  // Id de l'utilisateur courant, lu depuis la session (pas de round-trip).
  // Depuis la mig. 077, la RLS `events` renvoie aussi l'agenda des membres
  // gérés (manager/admin) : toute lecture PERSONNELLE doit donc filtrer
  // explicitement `user_id = self`, sinon l'agenda perso mélangerait les deux.
  private async currentUserId(): Promise<string> {
    if (!supabase) throw new Error('Supabase not configured');
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) throw makeApiError('not_authenticated');
    return uid;
  }

  // ═══════════════════════════════════════════════════════════════════
  // READ OPERATIONS
  // ═══════════════════════════════════════════════════════════════════

  /** Tout, par pages de clé jusqu'à la dernière, sans plafond (PER-01) : réservé à l'export. */
  // Les pages de clé vont du plus récent au plus ancien : on rend l'ordre de
  // la démo et du contrat, début croissant (`ORDER BY start_time, id`).
  async getAll(): Promise<CalendarEvent[]> {
    return (await this.getAllForExport()).reverse();
  }

  /** Nombre exact d'événements personnels, sans rapatrier les lignes. */
  async countAll(): Promise<number> {
    if (!supabase) throw new Error('Supabase not configured');
    const uid = await this.currentUserId();
    const { count, error } = await supabase
      .from('events')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', uid);
    if (error) throw normalizeApiError(error);
    return count ?? 0;
  }

  async getPage(params: PaginationParams = {}): Promise<PaginatedResult<CalendarEvent>> {
    if (!supabase) throw new Error('Supabase not configured');

    const limit = params.limit ?? DEFAULT_PAGE_SIZE;
    const uid = await this.currentUserId();

    let query = supabase
      .from('events')
      .select('*')
      .eq('user_id', uid)
      .order('start_time', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit + 1);

    if (params.cursor && params.cursorDate) {
      assertValidCursor(params.cursor, params.cursorDate);
      query = query.or(
        `start_time.lt.${params.cursorDate},and(start_time.eq.${params.cursorDate},id.lt.${params.cursor})`
      );
    }

    const { data, error } = await query;
    if (error) throw normalizeApiError(error);

    const rows = data || [];
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const lastItem = items[items.length - 1];

    return {
      data: items.map(mapEventFromDb),
      hasMore,
      nextCursor: hasMore && lastItem ? lastItem.id : null,
      nextCursorDate: hasMore && lastItem ? lastItem.start_time : null,
    };
  }

  async getAllForExport(): Promise<CalendarEvent[]> {
    // Les pages de `getPage` (clé `(start_time, id)` décroissante, curseur
    // validé avant interpolation, `user_id = self`) enchaînées jusqu'au bout.
    return fetchAllByCursor<CalendarEvent, { id: string; date: string }>(
      async (cursor) => {
        const page = await this.getPage({
          limit: PAGE_SIZE,
          cursor: cursor?.id,
          cursorDate: cursor?.date,
        });
        return {
          rows: page.data,
          next: page.nextCursor && page.nextCursorDate ? { id: page.nextCursor, date: page.nextCursorDate } : null,
        };
      },
      (a, b) => a.id === b.id && a.date === b.date,
    );
  }

  async getWindow(startISO: string, endISO: string): Promise<CalendarEvent[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const db = supabase;
    const uid = await this.currentUserId();
    const orFilter = buildWindowOrFilter(startISO, endISO);
    // Récurrents (toujours) + non-récurrents chevauchant la fenêtre. V14.2 :
    // SANS plafond. Une fenêtre est bornée par nature (la plage visible plus un
    // mois de marge) : la plafonner referait la troncature silencieuse.
    // Pages par décalage et non par clé : le filtre de fenêtre occupe déjà
    // le `.or()` qu'un curseur de clé demanderait.
    const rows = await fetchAllPages(async (from, to) => {
      const { data, error } = await db
        .from('events')
        .select('*')
        .eq('user_id', uid)
        .or(orFilter)
        .order('start_time', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw normalizeApiError(error);
      return data || [];
    }, PAGE_SIZE, UNCAPPED);
    return rows.map(mapEventFromDb);
  }

  async getLinkedToTasks(): Promise<CalendarEvent[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const db = supabase;
    const uid = await this.currentUserId();
    // `user_id = self` explicite : la RLS rend aussi l'agenda des membres gérés
    // (mig. 077). Sans plafond : sous-ensemble borné par les tâches planifiées.
    const rows = await fetchAllPages(async (from, to) => {
      const { data, error } = await db
        .from('events')
        .select('*')
        .eq('user_id', uid)
        .not('task_id', 'is', null)
        .order('start_time', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw normalizeApiError(error);
      return data || [];
    }, PAGE_SIZE, UNCAPPED);
    return rows.map(mapEventFromDb);
  }

  async getWindowForUser(userId: string, startISO: string, endISO: string): Promise<CalendarEvent[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const db = supabase;
    const orFilter = buildWindowOrFilter(startISO, endISO);
    // Agenda d'un subordonné : la RLS `events_manager_select` (mig. 077)
    // n'autorise que les membres gérés — le filtre user_id le cible.
    const rows = await fetchAllPages(async (from, to) => {
      const { data, error } = await db
        .from('events')
        .select('*')
        .eq('user_id', userId)
        .or(orFilter)
        .order('start_time', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw normalizeApiError(error);
      return data || [];
    }, PAGE_SIZE, UNCAPPED);
    return rows.map(mapEventFromDb);
  }

  async getBusyForUser(userId: string, startISO: string, endISO: string): Promise<BusySlot[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase.rpc('get_member_busy', { p_user: userId, p_from: startISO, p_to: endISO });
    if (error) throw normalizeApiError(error);
    return (data ?? []).map((slot) => ({ start: slot.start_time, end: slot.end_time }));
  }

  async getByTaskId(taskId: string): Promise<CalendarEvent[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('task_id', taskId)
      .order('start_time', { ascending: true });

    if (error) throw normalizeApiError(error);
    return (data || []).map(mapEventFromDb);
  }

  async getFiltered(filters: EventFilters): Promise<CalendarEvent[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const uid = await this.currentUserId();
    let query = supabase.from('events').select('*').eq('user_id', uid);

    if (filters.taskId) {
      query = query.eq('task_id', filters.taskId);
    }

    if (filters.startAfter) {
      query = query.gte('start_time', filters.startAfter);
    }

    if (filters.startBefore) {
      query = query.lte('start_time', filters.startBefore);
    }

    if (filters.endAfter) {
      query = query.gte('end_time', filters.endAfter);
    }

    if (filters.endBefore) {
      query = query.lte('end_time', filters.endBefore);
    }

    const { data, error } = await query.order('start_time', { ascending: true });

    if (error) throw normalizeApiError(error);
    return (data || []).map(mapEventFromDb);
  }

  // ═══════════════════════════════════════════════════════════════════
  // WRITE OPERATIONS
  // ═══════════════════════════════════════════════════════════════════

  async create(input: CreateEventInput, options?: CreateOptions): Promise<CalendarEvent> {
    if (!supabase) throw new Error('Supabase not configured');
    const user = await getCurrentUser();
    if (!user) throw makeApiError('not_authenticated');
    // `options.restoreId` ne vient JAMAIS d'un payload de formulaire :
    // c'est un second argument, reserve aux « Annuler » (R-08). La
    // whitelist `mapToDb` et le `user_id` pose depuis la session sont
    // inchanges.
    const dbInput = asInsert<'events'>({
      ...mapEventToDb(input),
      user_id: user.id,
      ...(options?.restoreId ? { id: options.restoreId } : {}),
    });

    const { data, error } = await supabase
      .from('events')
      .insert([dbInput])
      .select()
      .single();

    if (error) throw normalizeApiError(error);
    return mapEventFromDb(data);
  }

  async createForUser(userId: string, input: CreateEventInput): Promise<CalendarEvent> {
    if (!supabase) throw new Error('Supabase not configured');
    // user_id = le subordonné ciblé ; la RLS `events_manager_insert` (mig. 077)
    // valide que l'appelant gère bien cette personne. mapEventToDb n'émet
    // jamais user_id (frontière anti-mass-assignment) — on le pose ici.
    const dbInput = asInsert<'events'>({ ...mapEventToDb(input), user_id: userId });
    const { data, error } = await supabase
      .from('events')
      .insert([dbInput])
      .select()
      .single();

    if (error) throw normalizeApiError(error);
    return mapEventFromDb(data);
  }

  async update(id: string, updates: UpdateEventInput): Promise<CalendarEvent> {
    if (!supabase) throw new Error('Supabase not configured');
    const dbUpdates = mapEventToDb(updates);

    const { data, error } = await supabase
      .from('events')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw normalizeApiError(error);
    return mapEventFromDb(data);
  }

  async setOccurrenceRemoved(id: string, key: string, removed: boolean): Promise<CalendarEvent> {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase.from('events').select('exceptions').eq('id', id).single();
    if (error) throw normalizeApiError(error);
    return this.update(id, { exceptions: withOccurrence(data.exceptions, key, removed) });
  }

  async delete(id: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const { error } = await supabase
      .from('events')
      .delete()
      .eq('id', id);

    if (error) throw normalizeApiError(error);
  }

}
