import { describe, expect, it } from 'vitest';
import type { Task } from '@/modules/tasks/types';
import type { Habit } from '@/modules/habits/types';
import type { OKR } from '@/modules/okrs/types';
import { buildWeeklySnapshot, habitRate, isValidShareToken, sanitizeDisplayName, weekStartOf } from './report';

// Mercredi 25 novembre 2026, midi local : semaine du lundi 23.
const NOW = new Date(2026, 10, 25, 12, 0, 0);
const local = (d: number, h = 10) => new Date(2026, 10, d, h).toISOString();

const task = (p: Partial<Task>): Task => ({ id: 'x', name: 't', completed: false, ...p }) as Task;
const habit = (p: Partial<Habit>): Habit =>
  ({ id: 'h', name: 'Lire', color: '#22c55e', icon: 'book', completions: {}, ...p }) as Habit;
const okr = (p: Partial<OKR>): OKR => ({ id: 'o', title: 'Courir', progress: 40, completed: false, keyResults: [], ...p }) as OKR;

describe('buildWeeklySnapshot', () => {
  it('compte les tâches terminées et créées de la semaine seulement', () => {
    const s = buildWeeklySnapshot({
      tasks: [
        task({ completed: true, completedAt: local(24), createdAt: local(23) }),
        task({ completed: true, completedAt: local(20) }), // semaine précédente
        task({ completed: false, createdAt: local(25) }),
      ],
      habits: [],
      okrs: [],
      now: NOW,
      showNames: true,
    });
    expect(s.weekStart).toBe('2026-11-23');
    expect(s.tasksCompleted).toBe(1);
    expect(s.tasksCreated).toBe(2);
  });

  it('remplit la grille lundi → dimanche et rapporte aux jours écoulés', () => {
    const s = buildWeeklySnapshot({
      tasks: [],
      habits: [habit({ completions: { '2026-11-23': true, '2026-11-25': true, '2026-11-19': true } })],
      okrs: [],
      now: NOW,
      showNames: true,
    });
    expect(s.habits[0].days).toEqual([true, false, true, false, false, false, false]);
    expect(s.habitChecks).toBe(2);
    expect(s.habitSlots).toBe(3); // lundi, mardi, mercredi
    expect(habitRate(s)).toBe(67);
    expect(s.activity).toBe(2);
  });

  it('retire noms et titres quand l\'auteur ne veut pas les publier', () => {
    const s = buildWeeklySnapshot({ tasks: [], habits: [habit({})], okrs: [okr({})], now: NOW, showNames: false });
    expect(s.habits[0].name).toBeNull();
    expect(s.okrs[0].title).toBeNull();
    expect(JSON.stringify(s)).not.toContain('Lire');
  });

  it('ignore les OKR terminés, borne la progression et neutralise une couleur non hexadécimale', () => {
    const s = buildWeeklySnapshot({
      tasks: [],
      habits: [habit({ color: 'url(javascript:1)' })],
      okrs: [okr({ progress: 140 }), okr({ completed: true })],
      now: NOW,
      showNames: true,
    });
    expect(s.okrs).toEqual([{ title: 'Courir', progress: 100 }]);
    expect(s.habits[0].color).toBe('#6366f1');
  });

  it('une semaine vide a une activité nulle (jamais indexable)', () => {
    const s = buildWeeklySnapshot({ tasks: [], habits: [], okrs: [], now: NOW, showNames: true });
    expect(s.activity).toBe(0);
    expect(habitRate(s)).toBe(0);
  });
});

describe('aides', () => {
  it('weekStartOf rend le lundi, même un dimanche', () => {
    expect(weekStartOf(new Date(2026, 10, 29, 20)).getDate()).toBe(23);
  });

  it('sanitizeDisplayName nettoie et borne', () => {
    expect(sanitizeDisplayName('  <b>Axel</b>\n ')).toBe('bAxel/b');
    expect(sanitizeDisplayName('   ')).toBeNull();
    expect(sanitizeDisplayName('a'.repeat(100))?.length).toBe(60);
  });

  it('isValidShareToken refuse ce qui n\'est pas un uuid', () => {
    expect(isValidShareToken('3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6b')).toBe(true);
    expect(isValidShareToken('../etc')).toBe(false);
    expect(isValidShareToken(undefined)).toBe(false);
  });
});
