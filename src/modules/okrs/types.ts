import type { Visibility } from '@/lib/visibility';


// ═══════════════════════════════════════════════════════════════════
// OKRS MODULE - Type Definitions
// ═══════════════════════════════════════════════════════════════════

/**
 * KeyResult - Represents a measurable key result for an OKR
 */
export interface KeyResult {
  id: string;
  title: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  completed: boolean;
  estimatedTime: number;
  completedAt?: string | null;
  /**
   * Coefficient d'importance du KR dans la progression globale de l'OKR.
   * Entier 1–10, défaut 1. Absent/invalide → traité comme 1 (rétrocompat).
   * La progression OKR est une moyenne pondérée par ce poids.
   */
  weight?: number;
}

/**
 * OKR - Represents an Objective with Key Results
 */
export interface OKR {
  id: string;
  title: string;
  description: string;
  category: string;
  progress: number;
  completed: boolean;
  keyResults: KeyResult[];
  startDate: string;
  endDate: string;
  /** Visibilité sur le profil (mig. 270) : `null` = comme la catégorie. */
  visibility?: Visibility | null;
}

/**
 * Input type for creating a new OKR
 * - id is generated automatically
 */
export type CreateOKRInput = Omit<OKR, 'id'>;

/**
 * Input type for updating an existing OKR
 * - All fields except id are optional
 */
export type UpdateOKRInput = Partial<Omit<OKR, 'id'>>;

/**
 * Input type for updating a KeyResult
 */
export type UpdateKeyResultInput = Partial<Omit<KeyResult, 'id'>> & {
  /**
   * Geste « +1 / −1 » : l'écart s'ajoute à la valeur ENREGISTRÉE, pas à celle
   * de l'écran, et l'état terminé s'en déduit. `currentValue` ne sert alors qu'à
   * l'affichage immédiat. Absent : `currentValue` remplace la valeur.
   */
  step?: number;
};

/**
 * Valeur de chaque résultat clé à l'ouverture de la fiche, par identifiant. Une
 * valeur laissée telle quelle garde celle de la base, avancée ailleurs entre-temps.
 */
export type OpenedKrValues = Record<string, number>;

/**
 * Filter options for querying OKRs
 */
export interface OKRFilters {
  category?: string;
  completed?: boolean;
  startAfter?: string;
  endBefore?: string;
}

/**
 * OKRStatus - Represents the status of an OKR
 */
export type OKRStatus = 'not_started' | 'in_progress' | 'at_risk' | 'completed';
