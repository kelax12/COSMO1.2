// ═══════════════════════════════════════════════════════════════════
// Onglet Statistiques (mode entreprise) — calculs purs & testables
// Séparés du composant pour la couverture (helpers + *.test.ts, cf. TESTING).
// ═══════════════════════════════════════════════════════════════════

import {
  parseISO, isValid, subDays, startOfDay,
  startOfWeek, addWeeks, isWithinInterval, format,
} from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import type { TeamTask } from '@/modules/team-projects';
import type { TeamProject } from '@/modules/team-projects';
import type { TeamOKR } from '@/modules/team-okrs';
import type { OrgMember } from '@/modules/organizations';
import { loadPercent, weekLoad } from './my-work.helpers';
import { averageOkrPercent, okrRatioPercent, type OkrExec } from './okr-execution.helpers';

// ─── Période ──────────────────────────────────────────────────────────

export type StatsPeriod = '7' | '30' | '90' | 'all';

// `days` porte le CHIFFRE, l'ecran porte la phrase : « 7 j » et « Tout »
// etaient en dur, donc affiches en francais a un anglophone.
export const STATS_PERIODS: { id: StatsPeriod; days: number | null }[] = [
  { id: '7', days: 7 },
  { id: '30', days: 30 },
  { id: '90', days: 90 },
  { id: 'all', days: null },
];

/** Début de la fenêtre (minuit) ; null = pas de borne (« Tout »). */
export function periodStart(period: StatsPeriod, now: Date = new Date()): Date | null {
  const def = STATS_PERIODS.find((p) => p.id === period);
  if (!def || def.days === null) return null;
  return startOfDay(subDays(now, def.days));
}

const parse = (s: string | null | undefined): Date | null => {
  if (!s) return null;
  const d = parseISO(s);
  return isValid(d) ? d : null;
};

/** La tâche a-t-elle été créée dans la fenêtre [start, now] ? (start null = toujours vrai) */
export function isCreatedWithin(task: TeamTask, start: Date | null): boolean {
  if (!start) return true;
  const d = parse(task.createdAt);
  return d ? d >= start : true; // date illisible : ne pas exclure
}

/** Filtre les tâches créées dans la fenêtre. */
export function filterByPeriod(tasks: TeamTask[], start: Date | null): TeamTask[] {
  if (!start) return tasks;
  return tasks.filter((t) => isCreatedWithin(t, start));
}

/**
 * La tâche est-elle « active » dans la fenêtre [start, now] ? (reco #13)
 * Une tâche ouverte reste toujours pertinente (charge, retards) même créée
 * avant la fenêtre ; une tâche terminée compte si sa création OU sa complétion
 * tombe dans la fenêtre. start null = toujours vrai.
 */
export function isActiveWithin(task: TeamTask, start: Date | null): boolean {
  if (!start) return true;
  if (!task.completed) return true;
  const created = parse(task.createdAt);
  if (created && created >= start) return true;
  const completed = parse(task.completedAt);
  return completed ? completed >= start : true; // date illisible : ne pas exclure
}

/** Filtre les tâches actives dans la fenêtre (remplace le filtre par createdAt). */
export function filterByActivity(tasks: TeamTask[], start: Date | null): TeamTask[] {
  if (!start) return tasks;
  return tasks.filter((t) => isActiveWithin(t, start));
}

// ─── Retard ───────────────────────────────────────────────────────────

/**
 * Tâche en retard : non terminée, et dont l'échéance est strictement antérieure
 * à aujourd'hui (le jour même n'est pas « en retard »).
 *
 * `now` est injectable — et ce n'est pas de la coquetterie de testabilité.
 * L'implémentation précédente s'appuyait sur `isPast`/`isToday` de date-fns,
 * qui lisent l'horloge système sans paramètre possible. Les tests posaient donc
 * des échéances relatives à une date FIGÉE (`NOW = `) pendant que la
 * fonction, elle, comparait à la date RÉELLE :, une échéance
 * « dans 3 jours » du référentiel de test était devenue passée, et deux tests
 * se sont mis à échouer tout seuls. Ce n'était pas une régression de code mais
 * une bombe à retardement dans les tests — le genre qui finit par entraîner
 * l'équipe à ignorer une CI rouge (audit archi, H6).
 *
 * Avec un `now` explicite, la fonction est déterministe et le test ne peut plus
 * pourrir avec le temps.
 */
export const isOverdue = (t: TeamTask, now: Date = new Date()): boolean => {
  if (t.completed || !t.deadline) return false;
  const d = parse(t.deadline);
  if (!d) return false;
  return startOfDay(d) < startOfDay(now);
};

// ─── Synthèse (cartes) ────────────────────────────────────────────────

export interface StatsSummary {
  total: number;
  completed: number;
  completionRate: number; // 0..100
  overdueCount: number;
}

export function summarize(tasks: TeamTask[], now: Date = new Date()): StatsSummary {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  const overdueCount = tasks.filter((t) => isOverdue(t, now)).length;
  return {
    total,
    completed,
    completionRate: total ? Math.round((completed / total) * 100) : 0,
    overdueCount,
  };
}

/** Progression OKR moyenne (0..100) : la moyenne des cartes. */
export const overallOkrProgress = (okrs: TeamOKR[], exec: OkrExec): number => averageOkrPercent(okrs, exec);

// ─── Par membre (charge + complétion) ─────────────────────────────────

const firstName = (name: string) => name.split(' ')[0];

export interface MemberLoad {
  userId: string;
  name: string;
  open: number;
  done: number;
  total: number;
  completionRate: number; // 0..100
}

/**
 * Charge et complétion par membre. Une tâche multi-assignée compte pour chaque
 * assigné. Trié par tâches ouvertes décroissantes.
 */
export function memberLoad(tasks: TeamTask[], members: OrgMember[]): MemberLoad[] {
  const open = new Map<string, number>();
  const done = new Map<string, number>();
  for (const t of tasks) {
    for (const uid of t.assigneeIds) {
      if (t.completed) done.set(uid, (done.get(uid) ?? 0) + 1);
      else open.set(uid, (open.get(uid) ?? 0) + 1);
    }
  }
  return members
    .map((m) => {
      const o = open.get(m.userId) ?? 0;
      const d = done.get(m.userId) ?? 0;
      const total = o + d;
      return {
        userId: m.userId,
        name: firstName(m.displayName),
        open: o,
        done: d,
        total,
        completionRate: total ? Math.round((d / total) * 100) : 0,
      };
    })
    .sort((a, b) => b.open - a.open || b.total - a.total);
}

/** Retards par membre (nombre de tâches en retard assignées), trié desc, > 0 seulement. */
export function overdueByMember(
  tasks: TeamTask[],
  members: OrgMember[],
  now: Date = new Date(),
): { userId: string; name: string; count: number }[] {
  const byUser = new Map<string, number>();
  for (const t of tasks) {
    if (!isOverdue(t, now)) continue;
    for (const uid of t.assigneeIds) byUser.set(uid, (byUser.get(uid) ?? 0) + 1);
  }
  return members
    .map((m) => ({ userId: m.userId, name: firstName(m.displayName), count: byUser.get(m.userId) ?? 0 }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);
}

// ─── Charge d'équipe ──────────────────────────────────────────────────

export interface MemberWorkload {
  userId: string;
  name: string;
  /** Tâches ouvertes assignées. */
  open: number;
  /** Dont en retard. */
  overdue: number;
  /** Minutes estimées des tâches ouvertes en retard ou dues sous sept jours. */
  estimatedMinutes: number;
  /** Part de la semaine de 35 h occupée par `estimatedMinutes`. */
  loadPercent: number;
  /** Au moins une tâche ouverte est estimée, quelle que soit son échéance. */
  hasEstimate: boolean;
}

/**
 * Charge par membre : tâches ouvertes, retards, et heures de la semaine
 * comparées à 35 h. MÊME calcul que l'Aperçu (`weekLoad`) : une tâche
 * multi-assignée compte pour chacun de ses assignés.
 */
export function memberWorkload(
  tasks: TeamTask[],
  members: OrgMember[],
  now: Date = new Date(),
): MemberWorkload[] {
  return members
    .map((m) => {
      const mine = tasks.filter((t) => !t.completed && t.assigneeIds.includes(m.userId));
      const { minutes } = weekLoad(mine, now);
      return {
        userId: m.userId,
        name: firstName(m.displayName),
        open: mine.length,
        overdue: mine.filter((t) => isOverdue(t, now)).length,
        estimatedMinutes: minutes,
        loadPercent: loadPercent(minutes),
        hasEstimate: mine.some((t) => !!t.estimatedTime),
      };
    })
    .sort((a, b) => b.estimatedMinutes - a.estimatedMinutes || b.open - a.open);
}

// ─── Par projet ───────────────────────────────────────────────────────

export interface ProjectStat {
  id: string;
  name: string;
  color: string;
  open: number;
  overdue: number;
  total: number;
}

/** Répartition des tâches par projet (actifs, ceux qui ont ≥ 1 tâche), trié par ouvertes desc. */
export function projectBreakdown(tasks: TeamTask[], projects: TeamProject[], now: Date = new Date()): ProjectStat[] {
  const active = projects.filter((p) => !p.archivedAt);
  return active
    .map((p) => {
      const pt = tasks.filter((t) => t.projectId === p.id);
      return {
        id: p.id,
        name: p.name,
        color: p.color,
        open: pt.filter((t) => !t.completed).length,
        overdue: pt.filter((t) => isOverdue(t, now)).length,
        total: pt.length,
      };
    })
    .filter((p) => p.total > 0)
    .sort((a, b) => b.open - a.open || b.total - a.total);
}

// ─── Séries temporelles (semaines) ────────────────────────────────────

interface WeekBucket { start: Date; end: Date; label: string; }

/**
 * Découpe [start, now] en semaines (lundi→dimanche). Si start est null
 * (« Tout »), on remonte de `maxWeeks` semaines pour garder un graphe lisible.
 *
 * i18n — `weekStartsOn: 1` reste codé en dur, volontairement : seul le LIBELLÉ
 * suit la locale. Dériver le début de semaine de la locale ferait démarrer les
 * semaines le dimanche en anglais (règle CLDR en-US) et changerait donc les
 * chiffres eux-mêmes d'un utilisateur à l'autre — une statistique d'équipe doit
 * découper le temps de la même façon pour tout le monde.
 */
export function weekBuckets(start: Date | null, now: Date = new Date(), maxWeeks = 12): WeekBucket[] {
  const from = startOfWeek(start ?? subDays(now, maxWeeks * 7), { weekStartsOn: 1 });
  const buckets: WeekBucket[] = [];
  let cursor = from;
  // Borne dure pour éviter toute boucle infinie sur des dates aberrantes.
  for (let i = 0; i < 60 && cursor <= now; i++) {
    const end = addWeeks(cursor, 1);
    buckets.push({ start: cursor, end, label: format(cursor, 'd MMM', { locale: getDateLocale() }) });
    cursor = end;
  }
  // Limite à la fenêtre la plus récente si « Tout » explose le nombre de semaines.
  return buckets.slice(-maxWeeks);
}

/** Vélocité : nombre de tâches terminées (par completedAt) dans chaque semaine. */
export function velocityByWeek(
  tasks: TeamTask[],
  start: Date | null,
  now: Date = new Date(),
): { label: string; completed: number }[] {
  const buckets = weekBuckets(start, now);
  return buckets.map((b) => ({
    label: b.label,
    completed: tasks.filter((t) => {
      const d = parse(t.completedAt);
      return t.completed && d && isWithinInterval(d, { start: b.start, end: b.end });
    }).length,
  }));
}

/**
 * Tendance du taux de complétion : à la fin de chaque semaine, part des tâches
 * déjà créées qui sont terminées (completedAt ≤ fin de semaine). Donne une
 * courbe d'évolution du taux global (0..100).
 */
export function completionTrend(
  tasks: TeamTask[],
  start: Date | null,
  now: Date = new Date(),
): { label: string; rate: number }[] {
  const buckets = weekBuckets(start, now);
  return buckets.map((b) => {
    const createdBy = tasks.filter((t) => {
      const c = parse(t.createdAt);
      return c ? c <= b.end : true;
    });
    const completedBy = createdBy.filter((t) => {
      if (!t.completed) return false;
      const d = parse(t.completedAt);
      return d ? d <= b.end : true;
    });
    return {
      label: b.label,
      rate: createdBy.length ? Math.round((completedBy.length / createdBy.length) * 100) : 0,
    };
  });
}

// ─── Périmètre OKR (reco #15) ─────────────────────────────────────────

/**
 * Restreint les OKR au périmètre d'un manager : garde ceux dont ≥ 1 KR est
 * assigné à un membre du périmètre, plus les objectifs « collectifs » (aucun
 * KR assigné à personne). Exclut ceux clairement portés hors périmètre.
 * Admin : tout.
 */
export function scopeOkrs(okrs: TeamOKR[], scopedIds: Set<string>, isAdmin: boolean): TeamOKR[] {
  if (isAdmin) return okrs;
  return okrs.filter(
    (o) =>
      o.keyResults.some((kr) => kr.assigneeId && scopedIds.has(kr.assigneeId)) ||
      o.keyResults.every((kr) => !kr.assigneeId),
  );
}

// ─── OKR par objectif ─────────────────────────────────────────────────

export interface OkrStat { id: string; title: string; progress: number; krCount: number; }

/** Avancement par objectif (0..100, celui de la carte OKR), trié du moins avancé au plus avancé. */
export function okrBreakdown(okrs: TeamOKR[], exec: OkrExec): OkrStat[] {
  return okrs
    .map((o) => ({
      id: o.id,
      title: o.title,
      progress: okrRatioPercent(o.keyResults, exec.links, exec.statsById),
      krCount: o.keyResults.length,
    }))
    .sort((a, b) => a.progress - b.progress);
}

// ─── Comparaison de période (reco UI n° 38) ───────────────────────────
//
// Deux flux comparables d'une fenêtre à l'autre : ce qui a été CRÉÉ et ce
// qui a été TERMINÉ dedans. Le stock (ouvertes, en retard) ne se compare
// pas : on ne sait pas ce qu'il valait il y a trente jours.

export interface PeriodFlow { created: number; completed: number }

export function periodFlow(tasks: TeamTask[], from: Date, to: Date): PeriodFlow {
  const within = (s: string | null | undefined) => {
    const d = parse(s);
    return !!d && d >= from && d < to;
  };
  return {
    created: tasks.filter((t) => within(t.createdAt)).length,
    completed: tasks.filter((t) => t.completed && within(t.completedAt)).length,
  };
}

/** Fenêtre courante et fenêtre précédente de même durée ; null pour « Tout ». */
export function comparedWindows(period: StatsPeriod, now: Date = new Date()):
  { current: [Date, Date]; previous: [Date, Date] } | null {
  const start = periodStart(period, now);
  if (!start) return null;
  const span = now.getTime() - start.getTime();
  return { current: [start, now], previous: [new Date(start.getTime() - span), start] };
}

/** Variation en % arrondie ; null quand la base est nulle (« +∞ » ne dit rien). */
export const percentDelta = (current: number, previous: number): number | null =>
  previous === 0 ? null : Math.round(((current - previous) / previous) * 100);
