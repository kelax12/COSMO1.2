// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Types (profil social, mig. 270)
// ═══════════════════════════════════════════════════════════════════
//
// Un profil se CONSULTE : aucun type d'interaction ici (décision d'Axel).
// Décisions : la proposition « menu compte et profil » (docs/propositions/), mig. 270.

import type { Visibility } from '@/lib/visibility';

export type { Visibility };

/** Identifie un profil : par pseudo (tout le monde) ou par id (soi ou un ami). */
export type ProfileLookup = { username: string } | { userId: string };

export interface ProfileHabit {
  id: string;
  name: string;
  icon: string;
  color: string;
  visibility: Visibility;
  streakCurrent: number;
  streakBest: number;
  /** Jours cochés sur les jours prévus des 30 derniers jours, en %. `null` sans jour prévu. */
  successRate30: number | null;
  /** Jours cochés (`AAAA-MM-JJ`) des 12 dernières semaines. */
  calendar: string[];
}

export interface ProfileKeyResult {
  title: string;
  unit: string;
  currentValue: number;
  targetValue: number;
  completed: boolean;
}

export interface ProfileOKR {
  id: string;
  title: string;
  /** Réglage propre ; `null` = comme la catégorie. */
  visibility: Visibility | null;
  /** Niveau effectif (réglage propre, sinon catégorie, sinon privé). */
  effective: Visibility;
  progress: number;
  completed: boolean;
  endDate: string;
  keyResults: ProfileKeyResult[];
}

export interface ProfileTask {
  id: string;
  name: string;
  completedAt: string;
  visibility: Visibility | null;
  effective: Visibility;
}

/** Stats des 7 derniers jours : seules les stats visibles du lecteur sont présentes. */
export interface ProfileWeeklyStats {
  tasksDone?: number;
  habitsDone?: number;
  habitsPlanned?: number;
  krAdvanced?: number;
  agendaMinutes?: number;
}

/** Grille du temps travaillé : 26 semaines, jours non nuls seulement. */
export interface ProfileWorkTime {
  totalMinutes: number;
  /** Minutes par jour, clé `AAAA-MM-JJ`. Un jour absent vaut 0. */
  days: Record<string, number>;
}

export interface ProfilePreferences {
  defaultVisibilityHabits: Visibility;
  defaultVisibilityOkrs: Visibility;
  statsTasksVisibility: Visibility;
  statsHabitsVisibility: Visibility;
  statsKrVisibility: Visibility;
  statsAgendaVisibility: Visibility;
  worktimeVisibility: Visibility;
}

export interface Profile {
  /** Présent pour le propriétaire et un ami seulement. */
  id: string | null;
  /** `null` : compte existant qui n'a pas encore choisi son pseudo. */
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  isOwner: boolean;
  isFriend: boolean;
  publicProfile: boolean;
  /** Page `@pseudo` indexable (= interrupteur public). */
  indexable: boolean;
  /** Le lecteur ne voit que l'identité (« profil privé »). */
  isPrivate: boolean;
  /** Propriétaire seulement. */
  preferences: ProfilePreferences | null;
  habits: ProfileHabit[];
  okrs: ProfileOKR[];
  tasks: ProfileTask[];
  weeklyStats: ProfileWeeklyStats | null;
  workTime: ProfileWorkTime | null;
}

/** Ce que le propriétaire modifie sur sa ligne `profiles`. */
export interface UpdateMyProfileInput {
  username?: string;
  publicProfile?: boolean;
  /**
   * Nom affiché (production) : métadonnée du compte ET `profiles.display_name`.
   * En démo, le nom passe par `updateDemoProfile` (AuthContext), pas par ici.
   */
  displayName?: string;
}

export type ProfileItemKind = 'habit' | 'okr' | 'task' | 'category';

export interface SetItemVisibilityInput {
  kind: ProfileItemKind;
  id: string;
  /** `null` (« Comme la catégorie ») interdit pour une habitude. */
  visibility: Visibility | null;
}

export type ProfileReportReason = 'offensive' | 'impersonation' | 'spam' | 'other';
