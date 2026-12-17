// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Implémentation démo (localStorage)
//
// Le compte démo est le seul compte réel : son profil se construit à partir
// des dépôts démo des autres modules (injectés par le factory, pas d'import
// circulaire), ses réglages vivent sous `cosmo_profile`. Les amis sont
// fictifs (`local.seed.ts`). Pas de second compte : pas de visiteur, pas de
// signalement (`demo_unavailable`).
// ═══════════════════════════════════════════════════════════════════

import { readJson, writeJsonOrThrow } from '@/lib/safe-json';
import { makeApiError } from '@/lib/normalizeApiError';
import { getLocalDateString } from '@/lib/workTimeCalculator';
import { asVisibility, VISIBILITY_LEVELS, type Visibility } from '@/lib/visibility';
import { buildDemoUser } from '@/modules/auth/demo-profile';
import type { ICategoriesRepository } from '@/modules/categories/repository';
import type { Category } from '@/modules/categories/types';
import type { IEventsRepository } from '@/modules/events/repository';
import type { IFriendsRepository } from '@/modules/friends/repository';
import type { IHabitsRepository } from '@/modules/habits/repository';
import { scheduleOf } from '@/modules/habits/schedule';
import { calculateStreak } from '@/modules/habits/streak';
import type { Habit } from '@/modules/habits/types';
import type { IKRCompletionsRepository } from '@/modules/kr-completions/repository';
import type { IOKRsRepository } from '@/modules/okrs/repository';
import type { ITasksRepository } from '@/modules/tasks/repository';
import { PROFILE_STORAGE_KEY } from './constants';
import { buildDemoFriendProfiles, DEMO_DEFAULT_PREFERENCES } from './local.seed';
import type { IProfileRepository } from './repository';
import type {
  Profile,
  ProfileHabit,
  ProfileLookup,
  ProfilePreferences,
  ProfileReportReason,
  SetItemVisibilityInput,
  UpdateMyProfileInput,
} from './types';
import { availableUsername, normalizeUsername, usernameFromName, usernameProblem } from './username';
import { computeWorkTime } from './work-time';

export interface DemoProfileSources {
  tasks: ITasksRepository;
  events: IEventsRepository;
  habits: IHabitsRepository;
  okrs: IOKRsRepository;
  krCompletions: IKRCompletionsRepository;
  categories: ICategoriesRepository;
  friends: IFriendsRepository;
}

interface StoredProfile {
  username: string;
  publicProfile: boolean;
  preferences: ProfilePreferences;
}

const DEMO_ID = 'demo-user';

/** Niveau effectif d'un élément : réglage propre, sinon catégorie (héritée des parentes), sinon privé. */
export function effectiveVisibility(
  own: Visibility | null | undefined,
  categoryId: string | null | undefined,
  categories: readonly Category[],
): Visibility {
  if (own) return own;
  let current = categories.find((c) => c.id === categoryId);
  for (let depth = 0; current && depth <= 20; depth++) {
    if (current.visibility) return current.visibility;
    const parentId = current.parentId;
    current = parentId ? categories.find((c) => c.id === parentId) : undefined;
  }
  return 'private';
}

/** Record de séries d'une habitude démo (`completions` y porte tout l'historique). */
function bestStreak(habit: Habit, today: Date): number {
  const keys = Object.keys(habit.completions || {}).filter((k) => habit.completions[k]).sort();
  if (keys.length === 0) return 0;
  const isScheduled = scheduleOf(habit);
  let best = 0;
  let run = 0;
  const cursor = new Date(`${keys[0]}T12:00:00`);
  const end = getLocalDateString(today);
  for (let i = 0; i < 3650; i++) {
    const key = getLocalDateString(cursor);
    if (isScheduled(key)) {
      run = habit.completions[key] ? run + 1 : 0;
      best = Math.max(best, run);
    }
    if (key === end) break;
    cursor.setDate(cursor.getDate() + 1);
  }
  return best;
}

function toProfileHabit(habit: Habit, fallback: Visibility, today: Date): ProfileHabit {
  const isScheduled = scheduleOf(habit);
  const last84: string[] = [];
  let planned = 0;
  let done = 0;
  for (let i = 83; i >= 0; i--) {
    const key = getLocalDateString(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i));
    const checked = !!habit.completions?.[key];
    if (checked) last84.push(key);
    const created = habit.createdAt ? getLocalDateString(new Date(habit.createdAt)) : '';
    if (i < 30 && key >= created && isScheduled(key)) {
      planned++;
      if (checked) done++;
    }
  }
  return {
    id: habit.id,
    name: habit.name,
    icon: habit.icon,
    color: habit.color,
    visibility: habit.visibility ?? fallback,
    streakCurrent: calculateStreak(habit.completions || {}, today, isScheduled),
    streakBest: bestStreak(habit, today),
    successRate30: planned === 0 ? null : Math.round((100 * done) / planned),
    calendar: last84,
  };
}

export class LocalStorageProfileRepository implements IProfileRepository {
  constructor(private readonly s: DemoProfileSources) {}

  private read(): StoredProfile {
    const stored = readJson<Partial<StoredProfile>>(PROFILE_STORAGE_KEY);
    const prefs: ProfilePreferences = { ...DEMO_DEFAULT_PREFERENCES };
    for (const key of Object.keys(prefs) as (keyof ProfilePreferences)[]) {
      const v = asVisibility(stored?.preferences?.[key]);
      if (v) prefs[key] = v;
    }
    const username =
      typeof stored?.username === 'string' && usernameProblem(stored.username) === null
        ? stored.username
        : availableUsername(usernameFromName(buildDemoUser().name), new Set(), () => 42000);
    return { username, publicProfile: stored?.publicProfile === true, preferences: prefs };
  }

  private write(next: StoredProfile): void {
    writeJsonOrThrow(PROFILE_STORAGE_KEY, next);
  }

  private async ownProfile(today: Date): Promise<Profile> {
    const stored = this.read();
    const user = buildDemoUser();
    const [tasks, events, habits, okrs, krCompletions, categories] = await Promise.all([
      this.s.tasks.getAll(),
      this.s.events.getAll(),
      this.s.habits.fetchHabits(),
      this.s.okrs.getAll(),
      this.s.krCompletions.getAllForExport(),
      this.s.categories.getAll(),
    ]);
    const weekAgo = today.getTime() - 7 * 86400000;
    const doneThisWeek = tasks.filter(
      (t) => t.completed && t.completedAt && new Date(t.completedAt).getTime() >= weekAgo,
    );
    return {
      id: DEMO_ID,
      username: stored.username,
      displayName: user.name ?? null,
      avatarUrl: user.avatar ?? null,
      isOwner: true,
      isFriend: false,
      publicProfile: stored.publicProfile,
      indexable: stored.publicProfile,
      isPrivate: false,
      preferences: stored.preferences,
      habits: habits.map((h) => toProfileHabit(h, stored.preferences.defaultVisibilityHabits, today)),
      okrs: okrs.map((o) => ({
        id: o.id,
        title: o.title,
        visibility: o.visibility ?? null,
        effective: effectiveVisibility(o.visibility, o.category, categories),
        progress: o.progress,
        completed: o.completed,
        endDate: o.endDate,
        keyResults: o.keyResults.map((k) => ({
          title: k.title,
          unit: k.unit,
          currentValue: k.currentValue,
          targetValue: k.targetValue,
          completed: k.completed,
        })),
      })),
      tasks: doneThisWeek.map((t) => ({
        id: t.id,
        name: t.name,
        completedAt: t.completedAt as string,
        visibility: t.visibility ?? null,
        effective: effectiveVisibility(t.visibility, t.category, categories),
      })),
      weeklyStats: {
        tasksDone: doneThisWeek.length,
        krAdvanced: new Set(
          krCompletions.filter((c) => new Date(c.completedAt).getTime() >= weekAgo).map((c) => c.krId),
        ).size,
      },
      workTime: computeWorkTime({ tasks, events, habits, okrs, krCompletions }, today),
    };
  }

  async getProfile(lookup: ProfileLookup): Promise<Profile | null> {
    const today = new Date();
    const stored = this.read();
    const isMe =
      'userId' in lookup ? lookup.userId === DEMO_ID : normalizeUsername(lookup.username) === stored.username;
    if (isMe) return this.ownProfile(today);

    const friends = await this.s.friends.getAll();
    const seeded = buildDemoFriendProfiles(today);
    const match = Object.values(seeded).find((p) =>
      'userId' in lookup ? p.id === lookup.userId : p.username === normalizeUsername(lookup.username),
    );
    // Un ami retiré en démo n'est plus qu'un inconnu sans profil public : 404.
    return match && friends.some((f) => f.id === match.id) ? match : null;
  }

  async updateMyProfile(input: UpdateMyProfileInput): Promise<void> {
    const current = this.read();
    const next = { ...current };
    if (input.username !== undefined) {
      const username = normalizeUsername(input.username);
      const problem = usernameProblem(username);
      if (problem === 'format') throw makeApiError('invalid_input');
      if (problem === 'reserved') throw makeApiError('username_reserved');
      const taken = Object.values(buildDemoFriendProfiles(new Date())).some((p) => p.username === username);
      if (taken) throw makeApiError('username_taken');
      next.username = username;
    }
    if (input.publicProfile !== undefined) next.publicProfile = input.publicProfile;
    this.write(next);
  }

  async setPreferences(patch: Partial<ProfilePreferences>): Promise<void> {
    const current = this.read();
    const preferences = { ...current.preferences };
    for (const key of Object.keys(patch) as (keyof ProfilePreferences)[]) {
      const v = patch[key];
      if (v && VISIBILITY_LEVELS.includes(v)) preferences[key] = v;
    }
    this.write({ ...current, preferences });
  }

  async setItemVisibility({ kind, id, visibility }: SetItemVisibilityInput): Promise<void> {
    switch (kind) {
      case 'habit':
        if (visibility === null) throw makeApiError('invalid_input');
        await this.s.habits.updateHabit(id, { visibility });
        return;
      case 'okr':
        await this.s.okrs.update(id, { visibility });
        return;
      case 'task':
        await this.s.tasks.update(id, { visibility });
        return;
      case 'category':
        await this.s.categories.update(id, { visibility });
        return;
    }
  }

  async suggestUsername(): Promise<string | null> {
    return this.read().username;
  }

  async sendFriendRequestByUsername(username: string): Promise<void> {
    const target = Object.values(buildDemoFriendProfiles(new Date())).find(
      (p) => p.username === normalizeUsername(username),
    );
    if (!target) throw makeApiError('friend_user_not_found');
    throw makeApiError('already_friends');
  }

  async reportProfile(_username: string, _reason: ProfileReportReason): Promise<void> {
    throw makeApiError('demo_unavailable');
  }
}
