// ═══════════════════════════════════════════════════════════════════
// OKRS MODULE - Supabase Repository Implementation
// ═══════════════════════════════════════════════════════════════════

import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth-user';
import { normalizeApiError, makeApiError } from '@/lib/normalizeApiError';
import type { CreateOkrOptions, IOKRsRepository } from './repository';
import type { OKR, CreateOKRInput, UpdateOKRInput, UpdateKeyResultInput, OKRFilters, KeyResult, OpenedKrValues } from './types';
import { PaginationParams, PaginatedResult, DEFAULT_PAGE_SIZE } from '@/lib/pagination.types';
import { warnIfTruncated } from '@/lib/pagination.warning';
import { fetchKRsForOkrs } from './key-results.supabase.repository';
import { fetchAllPages, MAX_ROWS } from '@/lib/fetch-all-pages';
import { fromJson } from '@/lib/db-contract';
import { MAX_REPS_PER_WRITE } from '@/modules/kr-completions/constants';
import { OKRRow, mapOkrFromDb, mapOkrToDb } from './mappers';

export class SupabaseOKRsRepository implements IOKRsRepository {

  // ═══════════════════════════════════════════════════════════════════
  // READ OPERATIONS
  // ═══════════════════════════════════════════════════════════════════

  async getAll(): Promise<OKR[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const db = supabase;
    // Auto-pagination : plus de troncature silencieuse au-delà de 500 items.
    const raw = await fetchAllPages(async (from, to) => {
      const { data, error } = await db
        .from('okrs')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);
      if (error) throw normalizeApiError(error);
      return (data || []) as OKRRow[];
    });

    const rows = warnIfTruncated(raw, MAX_ROWS, 'okrs');
    const krMap = await fetchKRsForOkrs(rows);
    return rows.map(row => mapOkrFromDb(row, krMap.get(row.id) ?? []));
  }

  async getPage(params: PaginationParams = {}): Promise<PaginatedResult<OKR>> {
    if (!supabase) throw new Error('Supabase not configured');

    const limit = params.limit ?? DEFAULT_PAGE_SIZE;
    let query = supabase
      .from('okrs')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit + 1);

    if (params.cursor && params.cursorDate) {
      // Validate cursor params before template-interpolating them into the
      // PostgREST `.or()` filter — comma/paren/operator injection would let
      // a malicious caller (e.g. someone crafting a URL search param) bypass
      // the cursor cutoff or perturb the query. Faille N6.
      const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/;
      if (!UUID_RE.test(params.cursor) || !ISO_RE.test(params.cursorDate)) {
        throw makeApiError('invalid_input');
      }
      query = query.or(
        `created_at.lt.${params.cursorDate},and(created_at.eq.${params.cursorDate},id.lt.${params.cursor})`
      );
    }

    const { data, error } = await query;
    if (error) throw normalizeApiError(error);

    const rows = (data || []) as OKRRow[];
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const lastItem = items[items.length - 1];
    const krMap = await fetchKRsForOkrs(items);

    return {
      data: items.map(row => mapOkrFromDb(row, krMap.get(row.id) ?? [])),
      hasMore,
      nextCursor: hasMore && lastItem ? lastItem.id : null,
      nextCursorDate: hasMore && lastItem ? lastItem.created_at ?? null : null,
    };
  }

  async getById(id: string): Promise<OKR | null> {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('okrs')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw normalizeApiError(error);
    }
    if (!data) return null;

    const row = data as OKRRow;
    const krMap = await fetchKRsForOkrs([row]);
    return mapOkrFromDb(row, krMap.get(row.id) ?? []);
  }

  async getByCategory(category: string): Promise<OKR[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('okrs')
      .select('*')
      .eq('category', category)
      .order('created_at', { ascending: false });

    if (error) throw normalizeApiError(error);
    const rows = (data || []) as OKRRow[];
    const krMap = await fetchKRsForOkrs(rows);
    return rows.map(row => mapOkrFromDb(row, krMap.get(row.id) ?? []));
  }

  async getFiltered(filters: OKRFilters): Promise<OKR[]> {
    if (!supabase) throw new Error('Supabase not configured');
    let query = supabase.from('okrs').select('*');

    if (filters.category) query = query.eq('category', filters.category);
    if (filters.completed !== undefined) query = query.eq('completed', filters.completed);
    if (filters.startAfter) query = query.gte('start_date', filters.startAfter);
    if (filters.endBefore) query = query.lte('end_date', filters.endBefore);

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw normalizeApiError(error);

    const rows = (data || []) as OKRRow[];
    const krMap = await fetchKRsForOkrs(rows);
    return rows.map(row => mapOkrFromDb(row, krMap.get(row.id) ?? []));
  }

  // ═══════════════════════════════════════════════════════════════════
  // WRITE OPERATIONS
  // ═══════════════════════════════════════════════════════════════════

  /**
   * Toute écriture passe par une fonction SQL (mig. 296) : une requête, une
   * transaction. Sous RLS, `SECURITY INVOKER`. Client sans schéma : ces
   * fonctions entrent dans `database.types.ts` quand la migration est appliquée.
   */
  private async write(fn: 'create_okr' | 'update_okr' | 'advance_key_result', args: Record<string, unknown>): Promise<OKR> {
    if (!supabase) throw new Error('Supabase not configured');
    if (!(await getCurrentUser())) throw makeApiError('not_authenticated');
    const { data, error } = await (supabase as unknown as SupabaseClient).rpc(fn, args);
    if (error) throw normalizeApiError(error);
    const row = data as OKRRow;
    return mapOkrFromDb(row, fromJson<KeyResult[] | null>(row.key_results) ?? []);
  }

  async create(input: CreateOKRInput, options?: CreateOkrOptions): Promise<OKR> {
    // `restoreId` ne vient JAMAIS d'un formulaire : second argument, réservé aux
    // « Annuler » (R-08). `user_id` est posé par le serveur depuis la session.
    const { key_results, ...okr } = mapOkrToDb(input);
    return this.write('create_okr', {
      p_okr: okr,
      p_key_results: key_results ?? [],
      p_id: options?.restoreId ?? null,
      p_completions: options?.completions?.slice(0, MAX_REPS_PER_WRITE).map((c) => ({
        kr_id: c.krId, completed_at: c.completedAt, kr_title: c.krTitle, okr_title: c.okrTitle,
      })) ?? null,
    });
  }

  async update(id: string, updates: UpdateOKRInput, openedKrValues?: OpenedKrValues): Promise<OKR> {
    const { key_results, ...patch } = mapOkrToDb(updates);
    return this.write('update_okr', {
      p_okr: id,
      p_patch: patch,
      p_key_results: key_results ?? null,
      p_opened: openedKrValues ?? null,
    });
  }

  async delete(id: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    // key_results rows deleted by CASCADE
    const { error } = await supabase.from('okrs').delete().eq('id', id);
    if (error) throw normalizeApiError(error);
  }

  async updateKeyResult(okrId: string, keyResultId: string, updates: UpdateKeyResultInput): Promise<OKR> {
    // Liste blanche : `id` et `completedAt` ne partent pas.
    const { title, unit, currentValue, targetValue, estimatedTime, completed, weight, step } = updates;
    return this.write('advance_key_result', {
      p_okr: okrId,
      p_kr: keyResultId,
      p_patch: { title, unit, currentValue, targetValue, estimatedTime, completed, weight },
      p_step: step ?? null,
    });
  }
}
