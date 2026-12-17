import { describe, expect, it } from 'vitest';
import { mapPreferencesToDb, mapProfileFromRpc } from './mappers';

const FULL = {
  id: 'u1',
  username: 'elodie',
  display_name: 'Élodie',
  avatar_url: 'https://x/a.png',
  is_owner: true,
  is_friend: false,
  public_profile: true,
  indexable: true,
  private: false,
  preferences: {
    default_visibility_habits: 'friends',
    default_visibility_okrs: 'public',
    stats_tasks_visibility: 'public',
    stats_habits_visibility: 'friends',
    stats_kr_visibility: 'private',
    stats_agenda_visibility: 'nope',
    worktime_visibility: 'public',
  },
  habits: [
    { id: 'h1', name: 'Lire', icon: '📚', color: '#fff', visibility: 'public', streak_current: 3, streak_best: 9, success_rate_30: 80, calendar: ['2026-12-01', 4, null] },
    { name: 'sans id' },
    'pas un objet',
  ],
  okrs: [
    {
      id: 'o1', title: 'Courir', visibility: null, effective: 'friends', progress: 40, completed: false, end_date: '2027-01-01',
      key_results: [{ title: 'km', unit: 'km', current_value: '12', target_value: 'x', completed: true }, 7],
    },
    { title: 'sans id' },
  ],
  tasks: [
    { id: 't1', name: 'Tâche', completed_at: '2026-12-10', visibility: 'friends', effective: 'friends' },
    { id: 3 },
  ],
  weekly_stats: { tasks_done: 2, habits_done: 5, habits_planned: 7, kr_advanced: 1, agenda_minutes: 90 },
  work_time: { total_minutes: 120, days: { '2026-12-01': 60, '2026-12-02': 0, 'pas-une-date': 30, '2026-12-03': 'x' } },
};

describe('mapProfileFromRpc', () => {
  it('rend null quand la RPC rend NULL ou autre chose qu’un objet', () => {
    expect(mapProfileFromRpc(null)).toBeNull();
    expect(mapProfileFromRpc([])).toBeNull();
    expect(mapProfileFromRpc('x')).toBeNull();
  });

  it('relit chaque champ, écarte les entrées mal formées', () => {
    const p = mapProfileFromRpc(FULL);
    expect(p).toMatchObject({
      id: 'u1', username: 'elodie', displayName: 'Élodie', avatarUrl: 'https://x/a.png',
      isOwner: true, isFriend: false, publicProfile: true, indexable: true, isPrivate: false,
    });
    expect(p?.preferences).toEqual({
      defaultVisibilityHabits: 'friends', defaultVisibilityOkrs: 'public', statsTasksVisibility: 'public',
      statsHabitsVisibility: 'friends', statsKrVisibility: 'private', statsAgendaVisibility: 'private',
      worktimeVisibility: 'public',
    });
    expect(p?.habits).toEqual([
      { id: 'h1', name: 'Lire', icon: '📚', color: '#fff', visibility: 'public', streakCurrent: 3, streakBest: 9, successRate30: 80, calendar: ['2026-12-01'] },
    ]);
    expect(p?.okrs).toEqual([
      {
        id: 'o1', title: 'Courir', visibility: null, effective: 'friends', progress: 40, completed: false, endDate: '2027-01-01',
        keyResults: [{ title: 'km', unit: 'km', currentValue: 12, targetValue: 0, completed: true }],
      },
    ]);
    expect(p?.tasks).toEqual([{ id: 't1', name: 'Tâche', completedAt: '2026-12-10', visibility: 'friends', effective: 'friends' }]);
    expect(p?.weeklyStats).toEqual({ tasksDone: 2, habitsDone: 5, habitsPlanned: 7, krAdvanced: 1, agendaMinutes: 90 });
    expect(p?.workTime).toEqual({ totalMinutes: 120, days: { '2026-12-01': 60 } });
  });

  it('retombe sur le plus fermé quand les champs manquent', () => {
    const p = mapProfileFromRpc({ habits: [{ id: 'h' }], okrs: [{ id: 'o' }], tasks: [{ id: 't' }], weekly_stats: {}, work_time: {} });
    expect(p).toMatchObject({
      id: null, username: null, displayName: null, avatarUrl: null, isOwner: false, preferences: null,
      weeklyStats: null, workTime: { totalMinutes: 0, days: {} },
    });
    expect(p?.habits[0]).toMatchObject({ name: '', visibility: 'private', streakCurrent: 0, streakBest: 0, successRate30: null, calendar: [] });
    expect(p?.okrs[0]).toMatchObject({ title: '', visibility: null, effective: 'private', progress: 0, endDate: '', keyResults: [] });
    expect(p?.tasks[0]).toMatchObject({ name: '', completedAt: '', visibility: null, effective: 'private' });
    expect(mapProfileFromRpc({ weekly_stats: 'x', work_time: null })).toMatchObject({ weeklyStats: null, workTime: null });
  });
});

describe('mapPreferencesToDb', () => {
  it('n’écrit que les colonnes fournies (whitelist)', () => {
    expect(mapPreferencesToDb({})).toEqual({});
    expect(mapPreferencesToDb({
      defaultVisibilityHabits: 'public', defaultVisibilityOkrs: 'friends', statsTasksVisibility: 'private',
      statsHabitsVisibility: 'public', statsKrVisibility: 'friends', statsAgendaVisibility: 'private', worktimeVisibility: 'public',
    })).toEqual({
      default_visibility_habits: 'public', default_visibility_okrs: 'friends', stats_tasks_visibility: 'private',
      stats_habits_visibility: 'public', stats_kr_visibility: 'friends', stats_agenda_visibility: 'private', worktime_visibility: 'public',
    });
  });
});
