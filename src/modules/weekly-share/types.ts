// ═══════════════════════════════════════════════════════════════════
// WEEKLY-SHARE MODULE · types (partage hebdo « Fait avec Cosmo », mig. 268)
// ═══════════════════════════════════════════════════════════════════

/** Une habitude dans l'instantané : nom masqué (null) si l'auteur l'a choisi. */
export interface WeeklyHabitRow {
  name: string | null;
  color: string;
  /** Lundi → dimanche. */
  days: boolean[];
}

export interface WeeklyOkrRow {
  title: string | null;
  /** 0 à 100. */
  progress: number;
}

/** Rapport agrégé de la semaine : la SEULE donnée publiée. */
export interface WeeklySnapshot {
  v: 1;
  weekStart: string;
  tasksCompleted: number;
  tasksCreated: number;
  habitChecks: number;
  habitSlots: number;
  habits: WeeklyHabitRow[];
  okrs: WeeklyOkrRow[];
  /** Somme des actions de la semaine : 0 = page vide, jamais indexable. */
  activity: number;
}

/** Réglages de l'auteur (sa ligne `weekly_shares`). */
export interface WeeklyShareSettings {
  token: string;
  enabled: boolean;
  indexable: boolean;
  displayName: string | null;
  weekStart: string | null;
  snapshot: WeeklySnapshot | null;
  /** URL publique de l'image (Supabase Storage) ou data URL (démo). */
  imageUrl: string | null;
}

export interface PublishWeeklyShareInput {
  snapshot: WeeklySnapshot;
  indexable: boolean;
  displayName: string | null;
  image: Blob | null;
}

/** Ce que voit un visiteur anonyme (liste blanche de la RPC). */
export interface PublicWeeklyShare {
  displayName: string | null;
  weekStart: string | null;
  snapshot: WeeklySnapshot;
  indexable: boolean;
  imageUrl: string | null;
}
