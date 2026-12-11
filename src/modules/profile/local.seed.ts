// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Données de démonstration (seed)
// ═══════════════════════════════════════════════════════════════════
//
// Jeu de données seul : aucune lecture ni écriture de stockage ici.
// Profils des amis fictifs de la démo (mêmes ids que `DEMO_FRIENDS`,
// module `friends`) : ce qu'ils ont rendu visible à leurs amis. Dates
// relatives à `today`, aucune valeur tirée au hasard.

import { getLocalDateString } from '@/lib/workTimeCalculator';
import { seedText } from '@/lib/seed-i18n';
import type { Profile, ProfilePreferences, ProfileWorkTime } from './types';
import { workTimeWindow } from './work-time';

export const DEMO_DEFAULT_PREFERENCES: ProfilePreferences = {
  defaultVisibilityHabits: 'private',
  defaultVisibilityOkrs: 'private',
  statsTasksVisibility: 'private',
  statsHabitsVisibility: 'private',
  statsKrVisibility: 'private',
  statsAgendaVisibility: 'private',
  worktimeVisibility: 'private',
};

const day = (today: Date, offset: number) =>
  getLocalDateString(new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset));

/** Grille déterministe : un rythme par ami (`seed`), week-ends plus calmes. */
function demoWorkTime(today: Date, seed: number): ProfileWorkTime {
  const days: Record<string, number> = {};
  let total = 0;
  workTimeWindow(today).forEach((key, i) => {
    const weekday = new Date(`${key}T12:00:00`).getDay();
    const weekend = weekday === 0 || weekday === 6;
    const wave = (i * 7 + seed * 13) % 11;
    const minutes = weekend ? (wave > 7 ? 45 : 0) : [0, 30, 50, 90, 120, 150, 200, 240, 300, 380, 420][wave];
    if (minutes > 0) {
      days[key] = minutes;
      total += minutes;
    }
  });
  return { totalMinutes: total, days };
}

/** Calendrier de coches : un jour sur `every`, sur 12 semaines. */
const calendar = (today: Date, every: number) =>
  Array.from({ length: 84 }, (_, i) => 83 - i).filter((o) => o % every !== 0).map((o) => day(today, o));

export function buildDemoFriendProfiles(today: Date): Record<string, Profile> {
  const base = {
    isOwner: false,
    isFriend: true,
    publicProfile: false,
    indexable: false,
    isPrivate: false,
    preferences: null,
    avatarUrl: null,
  };
  return {
    'friend-1': {
      ...base,
      id: 'friend-1',
      username: 'marie_dupont',
      displayName: 'Marie Dupont',
      publicProfile: true,
      indexable: true,
      habits: [
        {
          id: 'demo-fh-1', name: seedText({ fr: 'Course à pied', en: 'Running' }), icon: '🏃', color: '#1D9E75',
          visibility: 'friends', streakCurrent: 12, streakBest: 31, successRate30: 83, calendar: calendar(today, 4),
        },
        {
          id: 'demo-fh-2', name: seedText({ fr: 'Lecture', en: 'Reading' }), icon: '📚', color: '#534AB7',
          visibility: 'public', streakCurrent: 5, streakBest: 18, successRate30: 70, calendar: calendar(today, 3),
        },
      ],
      okrs: [
        {
          id: 'demo-fo-1', title: seedText({ fr: 'Courir un semi-marathon', en: 'Run a half marathon' }),
          visibility: 'friends', effective: 'friends', progress: 60, completed: false, endDate: day(today, -45),
          keyResults: [
            { title: seedText({ fr: 'Kilomètres courus', en: 'Kilometers run' }), unit: 'km', currentValue: 180, targetValue: 300, completed: false },
          ],
        },
      ],
      tasks: [
        { id: 'demo-ft-1', name: seedText({ fr: 'Acheter des chaussures', en: 'Buy running shoes' }), completedAt: new Date(today.getTime() - 86400000).toISOString(), visibility: 'friends', effective: 'friends' },
      ],
      weeklyStats: { tasksDone: 9, habitsDone: 11, habitsPlanned: 14, agendaMinutes: 420 },
      workTime: demoWorkTime(today, 1),
    },
    'friend-2': {
      ...base,
      id: 'friend-2',
      username: 'jean_martin',
      displayName: 'Jean Martin',
      habits: [
        {
          id: 'demo-fh-3', name: seedText({ fr: 'Méditation', en: 'Meditation' }), icon: '🧘', color: '#D85A30',
          visibility: 'friends', streakCurrent: 21, streakBest: 21, successRate30: 93, calendar: calendar(today, 9),
        },
      ],
      okrs: [],
      tasks: [],
      weeklyStats: { tasksDone: 4, krAdvanced: 2 },
      workTime: demoWorkTime(today, 2),
    },
    'friend-3': {
      ...base,
      id: 'friend-3',
      username: 'sophie_bernard',
      displayName: 'Sophie Bernard',
      habits: [],
      okrs: [
        {
          id: 'demo-fo-2', title: seedText({ fr: 'Lancer mon portfolio', en: 'Launch my portfolio' }),
          visibility: null, effective: 'friends', progress: 35, completed: false, endDate: day(today, -20),
          keyResults: [
            { title: seedText({ fr: 'Projets publiés', en: 'Projects published' }), unit: '', currentValue: 2, targetValue: 6, completed: false },
          ],
        },
      ],
      tasks: [],
      weeklyStats: null,
      workTime: null,
    },
  };
}
