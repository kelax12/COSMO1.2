// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Lecture du JSON de `get_profile` (mig. 270)
//
// La RPC rend un `jsonb` : chaque champ est relu ici, rien n'est pris tel
// quel. Un champ absent ou mal formé retombe sur la valeur la plus fermée
// (privé, liste vide), jamais sur une valeur inventée.
// ═══════════════════════════════════════════════════════════════════

import { asInheritableVisibility, asVisibility, type Visibility } from '@/lib/visibility';
import type { DbPatch } from '@/lib/db-contract';
import type {
  Profile,
  ProfileHabit,
  ProfileKeyResult,
  ProfileOKR,
  ProfilePreferences,
  ProfileTask,
  ProfileWeeklyStats,
  ProfileWorkTime,
} from './types';

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const bool = (v: unknown): boolean => v === true;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const level = (v: unknown): Visibility => asVisibility(v) ?? 'private';

function mapHabit(v: unknown): ProfileHabit | null {
  if (!isObj(v) || !str(v.id)) return null;
  return {
    id: str(v.id) as string,
    name: str(v.name) ?? '',
    icon: str(v.icon) ?? '',
    color: str(v.color) ?? '',
    visibility: level(v.visibility),
    streakCurrent: num(v.streak_current) ?? 0,
    streakBest: num(v.streak_best) ?? 0,
    successRate30: num(v.success_rate_30),
    calendar: arr(v.calendar).map(str).filter((d): d is string => d !== null),
  };
}

function mapKeyResult(v: unknown): ProfileKeyResult | null {
  if (!isObj(v)) return null;
  return {
    title: str(v.title) ?? '',
    unit: str(v.unit) ?? '',
    currentValue: Number(v.current_value) || 0,
    targetValue: Number(v.target_value) || 0,
    completed: bool(v.completed),
  };
}

function mapOkr(v: unknown): ProfileOKR | null {
  if (!isObj(v) || !str(v.id)) return null;
  return {
    id: str(v.id) as string,
    title: str(v.title) ?? '',
    visibility: asInheritableVisibility(v.visibility) ?? null,
    effective: level(v.effective),
    progress: num(v.progress) ?? 0,
    completed: bool(v.completed),
    endDate: str(v.end_date) ?? '',
    keyResults: arr(v.key_results).map(mapKeyResult).filter((k): k is ProfileKeyResult => k !== null),
  };
}

function mapTask(v: unknown): ProfileTask | null {
  if (!isObj(v) || !str(v.id)) return null;
  return {
    id: str(v.id) as string,
    name: str(v.name) ?? '',
    completedAt: str(v.completed_at) ?? '',
    visibility: asInheritableVisibility(v.visibility) ?? null,
    effective: level(v.effective),
  };
}

function mapWeeklyStats(v: unknown): ProfileWeeklyStats | null {
  if (!isObj(v)) return null;
  const out: ProfileWeeklyStats = {};
  if (num(v.tasks_done) !== null) out.tasksDone = num(v.tasks_done) as number;
  if (num(v.habits_done) !== null) out.habitsDone = num(v.habits_done) as number;
  if (num(v.habits_planned) !== null) out.habitsPlanned = num(v.habits_planned) as number;
  if (num(v.kr_advanced) !== null) out.krAdvanced = num(v.kr_advanced) as number;
  if (num(v.agenda_minutes) !== null) out.agendaMinutes = num(v.agenda_minutes) as number;
  return Object.keys(out).length > 0 ? out : null;
}

function mapWorkTime(v: unknown): ProfileWorkTime | null {
  if (!isObj(v)) return null;
  const days: Record<string, number> = {};
  if (isObj(v.days)) {
    for (const [day, minutes] of Object.entries(v.days)) {
      const m = num(minutes);
      if (/^\d{4}-\d{2}-\d{2}$/.test(day) && m !== null && m > 0) days[day] = m;
    }
  }
  return { totalMinutes: num(v.total_minutes) ?? 0, days };
}

function mapPreferences(v: unknown): ProfilePreferences | null {
  if (!isObj(v)) return null;
  return {
    defaultVisibilityHabits: level(v.default_visibility_habits),
    defaultVisibilityOkrs: level(v.default_visibility_okrs),
    statsTasksVisibility: level(v.stats_tasks_visibility),
    statsHabitsVisibility: level(v.stats_habits_visibility),
    statsKrVisibility: level(v.stats_kr_visibility),
    statsAgendaVisibility: level(v.stats_agenda_visibility),
    worktimeVisibility: level(v.worktime_visibility),
  };
}

/** `null` si la RPC a rendu NULL (inconnu, masqué, id d'un non-ami). */
export function mapProfileFromRpc(v: unknown): Profile | null {
  if (!isObj(v)) return null;
  return {
    id: str(v.id),
    username: str(v.username),
    displayName: str(v.display_name),
    avatarUrl: str(v.avatar_url),
    isOwner: bool(v.is_owner),
    isFriend: bool(v.is_friend),
    publicProfile: bool(v.public_profile),
    indexable: bool(v.indexable),
    isPrivate: bool(v.private),
    preferences: mapPreferences(v.preferences),
    habits: arr(v.habits).map(mapHabit).filter((h): h is ProfileHabit => h !== null),
    okrs: arr(v.okrs).map(mapOkr).filter((o): o is ProfileOKR => o !== null),
    tasks: arr(v.tasks).map(mapTask).filter((t): t is ProfileTask => t !== null),
    weeklyStats: mapWeeklyStats(v.weekly_stats),
    workTime: mapWorkTime(v.work_time),
  };
}

/** Whitelist d'écriture des préférences (GRANT par colonne, mig. 270). */
export function mapPreferencesToDb(patch: Partial<ProfilePreferences>): DbPatch<'profiles'> {
  const out: DbPatch<'profiles'> = {};
  if (patch.defaultVisibilityHabits !== undefined) out.default_visibility_habits = patch.defaultVisibilityHabits;
  if (patch.defaultVisibilityOkrs !== undefined) out.default_visibility_okrs = patch.defaultVisibilityOkrs;
  if (patch.statsTasksVisibility !== undefined) out.stats_tasks_visibility = patch.statsTasksVisibility;
  if (patch.statsHabitsVisibility !== undefined) out.stats_habits_visibility = patch.statsHabitsVisibility;
  if (patch.statsKrVisibility !== undefined) out.stats_kr_visibility = patch.statsKrVisibility;
  if (patch.statsAgendaVisibility !== undefined) out.stats_agenda_visibility = patch.statsAgendaVisibility;
  if (patch.worktimeVisibility !== undefined) out.worktime_visibility = patch.worktimeVisibility;
  return out;
}
