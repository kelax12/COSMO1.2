// Calcul PUR du rapport hebdo : aucune lecture de stockage, aucune requête.
// Les clés de `habit.completions` sont en date MACHINE (gel C-03,
// src/lib/CLAUDE.md) : `format(d, 'yyyy-MM-dd')` sur une Date locale la produit.
import { addDays, format, startOfWeek } from 'date-fns';
import type { Task } from '@/modules/tasks/types';
import type { Habit } from '@/modules/habits/types';
import type { OKR } from '@/modules/okrs/types';
import type { WeeklySnapshot } from './types';
import { MAX_DISPLAY_NAME, MAX_HABITS, MAX_OKRS } from './constants';

const dayKey = (d: Date) => format(d, 'yyyy-MM-dd');

/** Lundi de la semaine de `now`, en date locale. */
export function weekStartOf(now: Date): Date {
  return startOfWeek(now, { weekStartsOn: 1 });
}

/** Les 7 clés de jour (lundi → dimanche) de la semaine qui commence à `weekStart`. */
export function weekDayKeys(weekStart: Date): string[] {
  return Array.from({ length: 7 }, (_, i) => dayKey(addDays(weekStart, i)));
}

function inWeek(instant: string | undefined | null, keys: Set<string>): boolean {
  if (!instant) return false;
  const d = new Date(instant);
  return !Number.isNaN(d.getTime()) && keys.has(dayKey(d));
}

const clampPct = (n: number) => Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : 0)));

export interface BuildSnapshotInput {
  tasks: readonly Task[];
  habits: readonly Habit[];
  okrs: readonly OKR[];
  now: Date;
  /** false : noms d'habitudes et titres d'OKR retirés de la publication. */
  showNames: boolean;
}

export function buildWeeklySnapshot({ tasks, habits, okrs, now, showNames }: BuildSnapshotInput): WeeklySnapshot {
  const start = weekStartOf(now);
  const keys = weekDayKeys(start);
  const keySet = new Set(keys);

  const tasksCompleted = tasks.filter((t) => t.completed && inWeek(t.completedAt, keySet)).length;
  const tasksCreated = tasks.filter((t) => inWeek(t.createdAt, keySet)).length;

  const habitRows = habits.slice(0, MAX_HABITS).map((h) => ({
    name: showNames ? h.name.slice(0, 40) : null,
    color: /^#[0-9a-f]{3,8}$/i.test(h.color) ? h.color : '#6366f1',
    days: keys.map((k) => h.completions?.[k] === true),
  }));
  const habitChecks = habitRows.reduce((n, r) => n + r.days.filter(Boolean).length, 0);
  // Cases écoulées seulement : un mercredi, la semaine n'a que 3 jours à cocher.
  const elapsed = Math.max(1, keys.filter((k) => k <= dayKey(now)).length);
  const habitSlots = habitRows.length * elapsed;

  const okrRows = okrs
    .filter((o) => !o.completed)
    .slice(0, MAX_OKRS)
    .map((o) => ({ title: showNames ? o.title.slice(0, 60) : null, progress: clampPct(o.progress) }));

  return {
    v: 1,
    weekStart: dayKey(start),
    tasksCompleted,
    tasksCreated,
    habitChecks,
    habitSlots,
    habits: habitRows,
    okrs: okrRows,
    activity: tasksCompleted + habitChecks,
  };
}

/** Pourcentage d'habitudes tenues sur les jours écoulés. */
export function habitRate(s: Pick<WeeklySnapshot, 'habitChecks' | 'habitSlots'>): number {
  return s.habitSlots > 0 ? clampPct((s.habitChecks / s.habitSlots) * 100) : 0;
}

/** Nom public choisi par l'auteur : texte nu, borné, vide = anonyme. */
export function sanitizeDisplayName(name: string | null | undefined): string | null {
  if (!name) return null;
  // eslint-disable-next-line no-control-regex
  const clean = name.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
  return clean ? clean.slice(0, MAX_DISPLAY_NAME) : null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const COLOR_RE = /^#[0-9a-f]{3,8}$/i;
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1_000_000, Math.trunc(v))) : 0);
const label = (v: unknown, max: number) => (typeof v === 'string' ? sanitizeDisplayName(v)?.slice(0, max) ?? null : null);
const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/**
 * Instantané relu depuis le stockage → forme publiée, ou `null`. La base ne
 * borne que la taille du JSON (16 Ko, mig. 268) : un auteur qui écrit sa ligne
 * par l'API REST, sans `buildWeeklySnapshot`, pourrait publier n'importe quelle
 * forme sur une page publique et indexable. Toute lecture repasse donc par les
 * mêmes bornes que l'écriture (comptes, longueurs, couleurs, 7 jours).
 */
export function sanitizeSnapshot(value: unknown): WeeklySnapshot | null {
  const s = record(value);
  if (s.v !== 1 || typeof s.weekStart !== 'string' || !DATE_RE.test(s.weekStart)) return null;
  const habits = (Array.isArray(s.habits) ? s.habits : []).slice(0, MAX_HABITS).map((h) => {
    const r = record(h);
    const days = Array.isArray(r.days) ? r.days : [];
    return {
      name: label(r.name, 40),
      color: typeof r.color === 'string' && COLOR_RE.test(r.color) ? r.color : '#6366f1',
      days: Array.from({ length: 7 }, (_, i) => days[i] === true),
    };
  });
  const okrs = (Array.isArray(s.okrs) ? s.okrs : []).slice(0, MAX_OKRS).map((o) => {
    const r = record(o);
    return { title: label(r.title, 60), progress: clampPct(typeof r.progress === 'number' ? r.progress : 0) };
  });
  const habitChecks = habits.reduce((n, r) => n + r.days.filter(Boolean).length, 0);
  const tasksCompleted = count(s.tasksCompleted);
  return {
    v: 1,
    weekStart: s.weekStart,
    tasksCompleted,
    tasksCreated: count(s.tasksCreated),
    // Recalculés depuis la grille : un taux publié ne dépasse jamais 100 %.
    habitChecks,
    habitSlots: Math.max(habitChecks, Math.min(count(s.habitSlots), habits.length * 7)),
    habits,
    okrs,
    activity: tasksCompleted + habitChecks,
  };
}

const UUID_RE =/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isValidShareToken = (t: string | null | undefined): t is string => !!t && UUID_RE.test(t);
