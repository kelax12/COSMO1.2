// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Grille du temps travaillé, calcul de démo
//
// Même définition que `_work_time_days` (mig. 270) : temps estimé des tâches
// faites, des habitudes cochées, des KR avancés, durée des événements, CHAQUE
// occurrence d'un récurrent comptée. En démo tout est local : jours en heure
// locale (la SQL compte en UTC, un visiteur n'ayant pas le fuseau du
// propriétaire).
// ═══════════════════════════════════════════════════════════════════

import { getLocalDateString, parseLocalDate } from '@/lib/workTimeCalculator';
import { expandRecurringEvents } from '@/modules/events/recurrence';
import type { CalendarEvent } from '@/modules/events/types';
import type { Habit } from '@/modules/habits/types';
import type { KRCompletion } from '@/modules/kr-completions/types';
import type { OKR } from '@/modules/okrs/types';
import type { Task } from '@/modules/tasks/types';
import { WORK_TIME_DAYS } from './constants';
import type { ProfileWorkTime } from './types';

export interface WorkTimeSources {
  tasks: readonly Task[];
  events: readonly CalendarEvent[];
  habits: readonly Habit[];
  okrs: readonly OKR[];
  krCompletions: readonly KRCompletion[];
}

/** Paliers fixes de la grille (décision d'Axel) : 0, < 1 h, 1 à 3 h, 3 à 6 h, 6 h et plus. */
export function workTimeLevel(minutes: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= 0) return 0;
  if (minutes < 60) return 1;
  if (minutes < 180) return 2;
  if (minutes < 360) return 3;
  return 4;
}

/** Les 182 jours de la grille, du plus ancien à `today` compris, en `AAAA-MM-JJ`. */
export function workTimeWindow(today: Date): string[] {
  const out: string[] = [];
  for (let i = WORK_TIME_DAYS - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    out.push(getLocalDateString(d));
  }
  return out;
}

export function computeWorkTime(s: WorkTimeSources, today: Date): ProfileWorkTime {
  const window = workTimeWindow(today);
  const inWindow = new Set(window);
  const days: Record<string, number> = {};
  const add = (day: string, minutes: number) => {
    if (!inWindow.has(day) || !(minutes > 0)) return;
    days[day] = (days[day] ?? 0) + minutes;
  };

  for (const t of s.tasks) {
    if (t.completed && t.completedAt) add(getLocalDateString(new Date(t.completedAt)), t.estimatedTime || 0);
  }
  for (const h of s.habits) {
    for (const [day, done] of Object.entries(h.completions || {})) if (done) add(day, h.estimatedTime || 0);
  }
  const krMinutes = new Map<string, number>();
  for (const o of s.okrs) for (const kr of o.keyResults || []) krMinutes.set(kr.id, kr.estimatedTime || 0);
  for (const c of s.krCompletions) add(getLocalDateString(new Date(c.completedAt)), krMinutes.get(c.krId) ?? 0);

  const from = parseLocalDate(window[0]);
  const to = parseLocalDate(window[window.length - 1]);
  to.setHours(23, 59, 59, 999);
  for (const e of expandRecurringEvents([...s.events], from, to)) {
    const start = new Date(e.start);
    const minutes = (new Date(e.end).getTime() - start.getTime()) / 60000;
    add(getLocalDateString(start), minutes);
  }

  const rounded: Record<string, number> = {};
  let total = 0;
  for (const [day, m] of Object.entries(days)) {
    const r = Math.round(m);
    if (r > 0) {
      rounded[day] = r;
      total += r;
    }
  }
  return { totalMinutes: total, days: rounded };
}
