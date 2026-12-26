// ═══════════════════════════════════════════════════════════════════
// OKRS MODULE - Implémentation de démo (localStorage)
// ═══════════════════════════════════════════════════════════════════

import { deadlineDayKey } from '@/lib/deadline';
import { OKR, KeyResult, CreateOKRInput, UpdateOKRInput, UpdateKeyResultInput, OKRFilters, OpenedKrValues } from './types';
import { recalcProgress } from './progress';
import { OKRS_STORAGE_KEY } from './constants';
import { PaginationParams, PaginatedResult, DEFAULT_PAGE_SIZE } from '@/lib/pagination.types';
import { KR_COMPLETIONS_STORAGE_KEY, MAX_REPS_PER_WRITE } from '@/modules/kr-completions/constants';
import { KRCompletion } from '@/modules/kr-completions/types';
import { safeGetItem, safeParseArray, safeSetItem, writeJsonOrThrow } from '@/lib/safe-json';
import { makeApiError } from '@/lib/normalizeApiError';
import type { CreateOkrOptions, IOKRsRepository } from './repository';
import { createDemoOkrs, localizeOkrs } from './local.seed';

// ═══════════════════════════════════════════════════════════════════
// LOCAL STORAGE REPOSITORY IMPLEMENTATION
// ═══════════════════════════════════════════════════════════════════

// Mapping des anciens IDs de catégorie OKR vers les IDs du système partagé
const CATEGORY_MIGRATIONS: Record<string, string> = {
  'personal': 'cat-2',
  'learning': 'cat-4',
  'health':   'cat-3',
  'okrcat-1': 'cat-1',
  'okrcat-2': 'cat-3',
  'okrcat-3': 'cat-4',
  'okrcat-4': 'cat-5',
};

// ── Journal « KR réalisés » ───────────────────────────────────────────
// Miroir de `okr_journal` (mig. 296) : une ligne par unité gagnée, à l'instant
// de l'écriture (pas à `kr.completedAt`, qui date l'achèvement), les plus
// récentes retirées en cas de baisse, `MAX_REPS_PER_WRITE` au plus (B18 : sans
// borne, « 50000 » tapé dans le champ remplissait le stockage).

const readJournal = (): KRCompletion[] =>
  safeParseArray<KRCompletion>(safeGetItem(KR_COMPLETIONS_STORAGE_KEY)) ?? [];

function journalDelta(journal: KRCompletion[], okr: OKR, kr: KeyResult, previousValue: number): KRCompletion[] {
  const delta = Math.round(kr.currentValue - previousValue);
  const count = Math.min(Math.abs(delta), MAX_REPS_PER_WRITE);
  if (delta > 0) {
    const completedAt = new Date().toISOString();
    return [...journal, ...Array.from({ length: count }, () => ({
      id: crypto.randomUUID(), krId: kr.id, okrId: okr.id, userId: 'demo-user',
      completedAt, krTitle: kr.title, okrTitle: okr.title,
    }))];
  }
  if (!(delta < 0)) return journal;
  const removed = new Set(
    journal
      .filter((c) => c.krId === kr.id)
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
      .slice(0, count)
      .map((c) => c.id),
  );
  return journal.filter((c) => !removed.has(c.id));
}

/** Miroir de `update_okr` : une valeur non retouchée garde celle qui est enregistrée. */
function mergeOpened(previous: KeyResult[], next: KeyResult[], opened?: OpenedKrValues): KeyResult[] {
  if (!opened) return next;
  const stored = new Map(previous.map((kr) => [kr.id, kr]));
  const merged = next.map((kr) => {
    const currentValue = stored.get(kr.id)?.currentValue;
    if (currentValue === undefined || currentValue === kr.currentValue || opened[kr.id] !== kr.currentValue) return kr;
    return { ...kr, currentValue, completed: kr.targetValue > 0 && currentValue >= kr.targetValue };
  });
  const listed = new Set(next.map((kr) => kr.id));
  return [...merged, ...previous.filter((kr) => !listed.has(kr.id) && !(kr.id in opened))];
}

export class LocalStorageOKRsRepository implements IOKRsRepository {
  /**
   * Get all OKRs from localStorage (or initialize with demo data).
   * Migrates legacy category IDs to the shared category system on first load.
   */
  private getOKRs(): OKR[] {
    const stored = safeParseArray<OKR>(safeGetItem(OKRS_STORAGE_KEY));
    // Corrompu ou stockage indisponible : on re-seme plutot que de faire
    // tomber la page (regle B14, helper `safeParseArray`).
    if (!stored) {
      const demo = localizeOkrs(createDemoOkrs());
      safeSetItem(OKRS_STORAGE_KEY, JSON.stringify(demo));
      return demo;
    }
    const okrs: OKR[] = stored;
    const migrated = okrs.map(okr => ({
      ...okr,
      category: CATEGORY_MIGRATIONS[okr.category] ?? okr.category,
    }));
    if (migrated.some((o, i) => o.category !== okrs[i].category)) {
      safeSetItem(OKRS_STORAGE_KEY, JSON.stringify(migrated));
    }
    return migrated;
  }

  /**
   * Objectifs et journal ensemble, comme la transaction de la base : un stockage
   * plein au second des deux remet le premier dans son état d'avant.
   */
  private save(okrs: OKR[], journal?: KRCompletion[]): void {
    const before = journal && readJournal();
    if (journal) writeJsonOrThrow(KR_COMPLETIONS_STORAGE_KEY, journal);
    try {
      writeJsonOrThrow(OKRS_STORAGE_KEY, okrs);
    } catch (error) {
      if (before) safeSetItem(KR_COMPLETIONS_STORAGE_KEY, JSON.stringify(before));
      throw error;
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  // READ OPERATIONS
  // ═══════════════════════════════════════════════════════════════════

  async getAll(): Promise<OKR[]> {
    return this.newestFirst(this.getOKRs());
  }

  /** La base trie `created_at DESC` ; la démo ajoute en fin de tableau, donc l'ordre s'inverse. */
  private newestFirst(okrs: OKR[]): OKR[] {
    return [...okrs].reverse();
  }

  async getById(id: string): Promise<OKR | null> {
    const okrs = this.getOKRs();
    return okrs.find(o => o.id === id) || null;
  }

  async getByCategory(category: string): Promise<OKR[]> {
    const okrs = this.getOKRs();
    return this.newestFirst(okrs.filter(o => o.category === category));
  }

  async getFiltered(filters: OKRFilters): Promise<OKR[]> {
    let okrs = this.getOKRs();

    if (filters.category) {
      okrs = okrs.filter(o => o.category === filters.category);
    }

    if (filters.completed !== undefined) {
      okrs = okrs.filter(o => o.completed === filters.completed);
    }

    if (filters.startAfter) {
      okrs = okrs.filter(o => o.startDate >= filters.startAfter!);
    }

    if (filters.endBefore) {
      okrs = okrs.filter(o => o.endDate <= filters.endBefore!);
    }

    return this.newestFirst(okrs);
  }

  // ═══════════════════════════════════════════════════════════════════
  // WRITE OPERATIONS
  // ═══════════════════════════════════════════════════════════════════

  async create(input: CreateOKRInput, options?: CreateOkrOptions): Promise<OKR> {
    const okrs = this.getOKRs();
    const newOKR: OKR = {
      ...input,
      // Parité avec les colonnes `date` de la base : un jour, pas un instant.
      startDate: deadlineDayKey(input.startDate),
      endDate: deadlineDayKey(input.endDate),
      // Parite avec le repository Supabase : `restoreId` vient d'un
      // « Annuler », jamais d'un formulaire (R-08).
      id: options?.restoreId ?? crypto.randomUUID(),
    };
    // La valeur initiale d'un KR n'entre PAS au journal : elle date d'avant le
    // suivi, et un KR créé à 32/100 gonflerait le graphique de 32 ce jour-là.
    // Seul un « Annuler » rejoue le sien (C-01), à ses horodatages d'origine et
    // sous des identifiants neufs : rien ne référence une ligne de journal.
    const krIds = new Set(newOKR.keyResults.map((kr) => kr.id));
    const replayed = (options?.completions ?? [])
      .slice(0, MAX_REPS_PER_WRITE)
      .filter((c) => krIds.has(c.krId))
      .map((c) => ({ ...c, id: crypto.randomUUID(), okrId: newOKR.id }));
    this.save([...okrs, newOKR], replayed.length > 0 ? [...readJournal(), ...replayed] : undefined);

    return newOKR;
  }

  async update(id: string, updates: UpdateOKRInput, openedKrValues?: OpenedKrValues): Promise<OKR> {
    const okrs = this.getOKRs();
    const index = okrs.findIndex(o => o.id === id);

    if (index === -1) {
      throw makeApiError('not_found');
    }

    const previous = okrs[index];

    // Whitelist updatable fields rather than spreading raw `updates` — keeps
    // the localStorage path aligned with the Supabase repo's `mapToDb` and
    // prevents accidental id/userId mutation via stray fields. Faille B19.
    const allowed: Partial<OKR> = {};
    if (updates.title !== undefined) allowed.title = updates.title;
    if (updates.description !== undefined) allowed.description = updates.description;
    if (updates.category !== undefined) allowed.category = updates.category;
    // Contrat ARC-01 : `mapOkrToDb` écrit `start_date`, la démo l'ignorait.
    if (updates.startDate !== undefined) allowed.startDate = deadlineDayKey(updates.startDate);
    if (updates.endDate !== undefined) allowed.endDate = deadlineDayKey(updates.endDate);
    if (updates.completed !== undefined) allowed.completed = updates.completed;
    if (updates.progress !== undefined) allowed.progress = updates.progress;
    if (updates.keyResults !== undefined) {
      allowed.keyResults = mergeOpened(previous.keyResults, updates.keyResults, openedKrValues);
      allowed.progress = recalcProgress(allowed.keyResults).progress;
    }
    const updatedOKR: OKR = { ...previous, ...allowed };
    okrs[index] = updatedOKR;

    // Un KR retiré emporte son journal (`kr_id` cascade en base, mig. 037) ; les
    // autres y inscrivent leur écart, dans les deux sens. Contrat ARC-01.
    let journal: KRCompletion[] | undefined;
    if (allowed.keyResults) {
      const previousById = new Map(previous.keyResults.map((kr) => [kr.id, kr]));
      const keptIds = new Set(allowed.keyResults.map((kr) => kr.id));
      journal = readJournal().filter((c) => keptIds.has(c.krId) || !previousById.has(c.krId));
      for (const kr of allowed.keyResults) {
        journal = journalDelta(journal, updatedOKR, kr, previousById.get(kr.id)?.currentValue ?? 0);
      }
    }
    this.save(okrs, journal);

    return updatedOKR;
  }

  async delete(id: string): Promise<void> {
    const okrs = this.getOKRs();
    const filtered = okrs.filter(o => o.id !== id);
    // Idempotent, comme le DELETE de la base (0 ligne, pas d'erreur), contrat ARC-01.
    if (filtered.length === okrs.length) return;

    // En base, `kr_completions.okr_id` cascade depuis `okrs` (mig. 009) : sans
    // cette purge, « Annuler » (C-01) rejouait le journal par-dessus lui-même
    // et le doublait. Contrat ARC-01.
    this.save(filtered, readJournal().filter((c) => c.okrId !== id));
  }

  // ═══════════════════════════════════════════════════════════════════
  // KEY RESULT OPERATIONS
  // ═══════════════════════════════════════════════════════════════════

  async getPage(params: PaginationParams = {}): Promise<PaginatedResult<OKR>> {
    // Même ordre que la base et que `getAll` : le plus récent d'abord (contrat ARC-01).
    const okrs = this.newestFirst(this.getOKRs());
    const limit = params.limit ?? DEFAULT_PAGE_SIZE;
    let startIndex = 0;
    if (params.cursor) {
      const cursorIndex = okrs.findIndex(o => o.id === params.cursor);
      if (cursorIndex !== -1) startIndex = cursorIndex + 1;
    }
    const slice = okrs.slice(startIndex, startIndex + limit + 1);
    const hasMore = slice.length > limit;
    const items = hasMore ? slice.slice(0, limit) : slice;
    return {
      data: items,
      hasMore,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
      nextCursorDate: null,
    };
  }

  async updateKeyResult(okrId: string, keyResultId: string, updates: UpdateKeyResultInput): Promise<OKR> {
    const okrs = this.getOKRs();
    const okrIndex = okrs.findIndex(o => o.id === okrId);

    if (okrIndex === -1) {
      throw makeApiError('not_found');
    }

    const okr = okrs[okrIndex];
    const krIndex = okr.keyResults.findIndex(kr => kr.id === keyResultId);

    if (krIndex === -1) {
      throw makeApiError('not_found');
    }

    const stored = okr.keyResults[krIndex];
    const { step, ...fields } = updates;

    // Update the key result + auto-set completedAt (equivalent to Supabase trigger)
    const merged = { ...stored, ...fields };
    if (step !== undefined) {
      merged.currentValue = Math.max(0, stored.currentValue + step);
      merged.completed = merged.targetValue > 0 && merged.currentValue >= merged.targetValue;
    }
    if (merged.completed && !merged.completedAt) {
      merged.completedAt = new Date().toISOString();
    }
    if (merged.completed === false) {
      merged.completedAt = null;
    }
    okr.keyResults[krIndex] = merged;

    // Recalcule la progression via la source unique pondérée (recalcProgress) :
    // moyenne pondérée par le coefficient des KR + garde divide-by-zero (B17).
    // `okr.completed` (archivé) ne bouge pas : seule la personne archive (mig. 303).
    okr.progress = recalcProgress(okr.keyResults).progress;

    okrs[okrIndex] = okr;
    this.save(okrs, journalDelta(readJournal(), okr, merged, stored.currentValue));

    return okr;
  }
}
