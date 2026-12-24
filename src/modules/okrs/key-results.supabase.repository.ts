// ═══════════════════════════════════════════════════════════════════
// OKRS MODULE - Lecture de la table key_results (écriture : mig. 296)
// ═══════════════════════════════════════════════════════════════════

import { supabase } from '@/lib/supabase';
import { warnIfTruncated } from '@/lib/pagination.warning';
import { fetchAllPages, MAX_ROWS } from '@/lib/fetch-all-pages';
import type { KeyResult } from './types';
import { OKRRow, KRRow, mapKRFromDb } from './mappers';
import { fromJson } from '@/lib/db-contract';

// ─── Fetch KRs from dedicated table, fallback to JSONB ──────────────────

export async function fetchKRsForOkrs(okrRows: OKRRow[]): Promise<Map<string, KeyResult[]>> {
  if (!supabase || okrRows.length === 0) return new Map();

  const db = supabase;
  const okrIds = okrRows.map(r => r.id);
  // PER-01 : par pages `.range`. Sans elles, PostgREST plafonne en silence à
  // son `max-rows` (1 000) et des KR disparaissaient sans erreur ; le plafond
  // `MAX_ROWS` est signalé par `warnIfTruncated`. Une erreur garde le repli.
  let data: KRRow[] | null;
  try {
    const raw = await fetchAllPages(async (from, to) => {
      const { data: page, error } = await db
        .from('key_results')
        .select('*')
        .in('okr_id', okrIds)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw error;
      return (page || []) as KRRow[];
    });
    data = warnIfTruncated(raw, MAX_ROWS, 'key_results');
  } catch {
    data = null;
  }

  const krMap = new Map<string, KeyResult[]>();

  if (!data || data.length === 0) {
    // Fallback: use JSONB data from okrs table
    for (const row of okrRows) {
      krMap.set(row.id, fromJson<KeyResult[] | null>(row.key_results) || []);
    }
    return krMap;
  }

  for (const kr of data as KRRow[]) {
    const list = krMap.get(kr.okr_id) ?? [];
    list.push(mapKRFromDb(kr));
    krMap.set(kr.okr_id, list);
  }

  // For OKRs with no rows in key_results table, fallback to JSONB.
  // KR créés ensemble partagent `created_at` : le départage par `id` (uuid)
  // est aléatoire, l'ordre saisi est celui du JSONB `okrs.key_results`.
  for (const row of okrRows) {
    const list = krMap.get(row.id);
    const jsonbKRs = fromJson<KeyResult[] | null>(row.key_results);
    if (list && jsonbKRs?.length) {
      const pos = new Map(jsonbKRs.map((k, i) => [k.id, i]));
      list.sort((x, y) => (pos.get(x.id) ?? Infinity) - (pos.get(y.id) ?? Infinity));
    }
    if (!krMap.has(row.id)) {
      krMap.set(row.id, fromJson<KeyResult[] | null>(row.key_results) || []);
    }
  }

  return krMap;
}
