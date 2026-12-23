// ═══════════════════════════════════════════════════════════════════
// okrs/mappers — frontière de mapping DB ↔ domaine (anti-mass-assignment).
// Extrait de supabase.repository.ts. Fonctions pures, testables. Le `mapToDb`
// ne doit JAMAIS émettre `user_id` (ajouté explicitement dans create()).
// ═══════════════════════════════════════════════════════════════════
import { OKR, KeyResult } from './types';
import { krWeight } from './progress';
import { toJson } from '@/lib/db-contract';
import type { ColumnsExist, DbPatch, DbRow, Json, Verified } from '@/lib/db-contract';
import { asInheritableVisibility } from '@/lib/visibility';
import { deadlineDayKey } from '@/lib/deadline';

// ─── DB row types ────────────────────────────────────────────────────────────

export interface OKRRow {
  id: string;
  title: string;
  description: string;
  /** UUID de catégorie, NULL = aucune (mig. 145). */
  category: string | null;
  progress: number;
  completed: boolean;
  /** JSONB — kept for backward compat ; la source est la table `key_results`. */
  key_results: Json;
  start_date: string;
  end_date: string;
  user_id?: string;
  created_at?: string | null;
  /** Mig. 270 : absente d'une ligne servie avant la migration. */
  visibility?: string | null;
}

export interface KRRow {
  id: string;
  okr_id: string;
  user_id: string;
  title: string;
  unit: string;
  current_value: number;
  target_value: number;
  estimated_time: number;
  completed: boolean;
  completed_at: string | null;
  weight?: number;
}

/** Ce que `mapOkrToDb` émet : sans `id` ni `user_id` (faille V1, garantie par `DbPatch`). */
export type OKRDbInput = DbPatch<'okrs'>;

// ─── Mappers ───────────────────────────────────────────────────────────────

export const mapKRFromDb = (row: KRRow): KeyResult => ({
  id: row.id,
  title: row.title,
  unit: row.unit,
  currentValue: Number(row.current_value),
  targetValue: Number(row.target_value),
  estimatedTime: row.estimated_time,
  completed: row.completed,
  completedAt: row.completed_at ?? null,
  weight: krWeight(row),
});

export const mapKRToDb = (kr: KeyResult, okrId: string, userId: string) => ({
  id: kr.id,
  okr_id: okrId,
  user_id: userId,
  title: kr.title,
  unit: kr.unit,
  current_value: kr.currentValue,
  target_value: kr.targetValue,
  estimated_time: kr.estimatedTime,
  completed: kr.completed,
  weight: krWeight(kr),
});

export const mapOkrFromDb = (row: OKRRow, keyResults: KeyResult[]): OKR => ({
  id: row.id,
  title: row.title,
  description: row.description,
  // Lecture symetrique : la base rend NULL, le modele porte `''`.
  category: row.category ?? '',
  progress: row.progress,
  completed: row.completed,
  keyResults,
  startDate: row.start_date,
  endDate: row.end_date,
  visibility: asInheritableVisibility(row.visibility),
});

// ⚠️ Ne JAMAIS émettre user_id ici (mass-assignment V1) — il est ajouté
// explicitement dans create() depuis supabase.auth.getUser().
export const mapOkrToDb = (input: Partial<OKR>): OKRDbInput => {
  const result: OKRDbInput = {};
  if (input.title !== undefined) result.title = input.title;
  if (input.description !== undefined) result.description = input.description;
  // 🔴 `''` (NO_CATEGORY côté TypeScript) devient NULL en base depuis la
  // mig. 145 : une clé étrangère ne peut pas référencer la chaîne vide.
  // ⚠️ La conversion vit ICI, et NULLE PART AILLEURS. Propager `null` jusqu'aux
  // composants imposerait de revoir des dizaines de comparaisons
  // `t.category === ...` pour un gain nul, et créerait DEUX marqueurs d'absence
  // à vérifier partout — exactement ce que le commentaire d'`impact.ts`
  // interdit.
  if (input.category !== undefined) result.category = input.category === '' ? null : input.category;
  if (input.progress !== undefined) result.progress = input.progress;
  if (input.completed !== undefined) result.completed = input.completed;
  if (input.keyResults !== undefined) result.key_results = toJson(input.keyResults);
  // Colonnes `date` : un instant y perdait son jour (minuit à Paris = la veille en UTC).
  if (input.startDate !== undefined) result.start_date = deadlineDayKey(input.startDate);
  if (input.endDate !== undefined) result.end_date = deadlineDayKey(input.endDate);
  if (input.visibility !== undefined) result.visibility = input.visibility;
  return result;
};

// ARC-07 : une colonne renommée en base casse `tsc` ici, pas en production.
export type OKRRowContract = Verified<ColumnsExist<OKRRow, DbRow<'okrs'>>>;
export type KRRowContract = Verified<ColumnsExist<KRRow, DbRow<'key_results'>>>;
