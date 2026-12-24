// ═══════════════════════════════════════════════════════════════════
// OKRS MODULE - Interface du repository (contrat des deux implémentations)
// ═══════════════════════════════════════════════════════════════════
//
// Forme unique (V12.3, src/modules/CLAUDE.md § Forme d'un module) : ce fichier ne
// porte que l'interface et ses types. Démo : `local.repository.ts`, seed :
// `local.seed.ts`, production : `supabase.repository.ts`.

import type { OKR, CreateOKRInput, UpdateOKRInput, UpdateKeyResultInput, OKRFilters, OpenedKrValues } from './types';
import type { PaginationParams, PaginatedResult } from '@/lib/pagination.types';
import type { KRCompletion } from '@/modules/kr-completions/types';
import type { CreateOptions } from '@/lib/restore-id';

// ═══════════════════════════════════════════════════════════════════
// REPOSITORY INTERFACE
// ═══════════════════════════════════════════════════════════════════

export interface CreateOkrOptions extends CreateOptions {
  /**
   * Journal à rejouer avec un « Annuler » (C-01), à ses dates d'origine. Ici et
   * non dans un appel à part : l'objectif et son journal reviennent ensemble ou
   * pas du tout. Borné à `MAX_REPS_PER_WRITE` (B18).
   */
  completions?: KRCompletion[];
}

/** Chaque écriture est entière ou refusée : objectif, résultats clés et journal ensemble. */
export interface IOKRsRepository {
  // Read operations
  getAll(): Promise<OKR[]>;
  getById(id: string): Promise<OKR | null>;
  getByCategory(category: string): Promise<OKR[]>;
  getFiltered(filters: OKRFilters): Promise<OKR[]>;
  getPage(params?: PaginationParams): Promise<PaginatedResult<OKR>>;

  // Write operations
  create(input: CreateOKRInput, options?: CreateOkrOptions): Promise<OKR>;
  update(id: string, updates: UpdateOKRInput, openedKrValues?: OpenedKrValues): Promise<OKR>;
  delete(id: string): Promise<void>;

  // KeyResult operations
  updateKeyResult(okrId: string, keyResultId: string, updates: UpdateKeyResultInput): Promise<OKR>;
}
