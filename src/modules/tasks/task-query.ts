// ═══════════════════════════════════════════════════════════════════
// Requête de tâches : le contrat commun des deux repositories (V14.1, PER-01)
// ═══════════════════════════════════════════════════════════════════
//
// Une `TaskQuery` décrit un SOUS-ENSEMBLE de tâches. Le repository Supabase la
// traduit en filtres PostgREST sur `get_my_tasks()` ; la démo l'applique en
// mémoire avec `matchesTaskQuery`. Les deux doivent rendre exactement les
// mêmes lignes, dans le même ordre : c'est ce que vérifie la suite de contrat
// (`src/test/contracts/__test__/tasks.contract.ts`).
//
// ORDRE ET CURSEUR. Toute lecture paginée est triée par `created_at`
// décroissant puis `id` décroissant, et le curseur est le couple de la
// dernière ligne vue. C'est un curseur de CLÉ (keyset), pas un décalage :
// une tâche créée entre deux pages porte un `created_at` plus récent que le
// curseur, elle tombe donc AVANT lui et ne décale rien. Ni doublon, ni trou.
// Un `offset` aurait fait glisser toute la suite d'un cran.
//
// Aucun filtre ici ne s'exprime en `.or()` côté Supabase : le curseur en
// est déjà un, et deux paramètres `or` sur la même requête ne sont pas un
// terrain sur lequel s'appuyer. Les priorités passent par `in.(…)`, pas par
// une plage avec exception pour 0.
import type { Task } from './types';
import { deadlineDayKey } from '@/lib/deadline';
import { makeApiError } from '@/lib/normalizeApiError';

export interface TaskQuery {
  /** `active` : non terminées. `completed` : terminées. Absent : toutes. */
  status?: 'active' | 'completed';
  /**
   * `true` : archivées seules. `false` : sans elles. Absent : toutes, sauf avec
   * `status: 'active'`, qui les écarte (une tâche archivée n'est plus à faire).
   */
  archived?: boolean;
  /** Terminées le ou après cet instant ISO (inclus). Implique `completed`. */
  completedSince?: string;
  /** Terminées strictement avant cet instant ISO. Implique `completed`. */
  completedBefore?: string;
  /** Sous-chaîne du nom, sans casse. */
  search?: string;
  /** Identifiants de catégorie acceptés. `''` = sans catégorie. Vide : aucune ligne. */
  categories?: readonly string[];
  /** Priorités acceptées (0 à 5). Vide : aucune ligne. */
  priorities?: readonly number[];
  /** Identifiants acceptés. Vide : aucune ligne. */
  ids?: readonly string[];
  /** Échéance, clé de jour `YYYY-MM-DD` incluse, dans le fuseau retenu. */
  deadlineFrom?: string;
  /** Échéance, clé de jour `YYYY-MM-DD` incluse, dans le fuseau retenu. */
  deadlineTo?: string;
}

/** Curseur d'une page : la dernière ligne vue. */
export interface TaskCursor {
  id: string;
  createdAt: string;
}

/** Une liste explicitement vide ne peut rien rendre : inutile d'interroger. */
export function isEmptyTaskQuery(q: TaskQuery): boolean {
  return q.categories?.length === 0 || q.priorities?.length === 0 || q.ids?.length === 0;
}

/**
 * `''` (sans catégorie) est NULL en base : il se lit par `is.null`, qui ne se
 * combine avec `in.(…)` que dans un `.or()`, déjà pris par le curseur. Les deux
 * repositories refusent donc la combinaison, pour rester d'accord entre eux.
 */
export function assertSupportedTaskQuery(q: TaskQuery): void {
  if (q.categories?.includes('') && q.categories.some((c) => c !== '')) {
    throw makeApiError('invalid_input');
  }
}

/** Vrai si la requête ne vise que des tâches terminées. */
export function wantsCompleted(q: TaskQuery): boolean {
  return q.status === 'completed' || !!q.completedSince || !!q.completedBefore;
}

/** Filtre d'archivage effectif, le même pour la base et la démo ; `undefined` : aucun. */
export function archivedFilter(q: TaskQuery): boolean | undefined {
  return q.archived ?? (q.status === 'active' ? false : undefined);
}

function matchesArchived(task: Task, q: TaskQuery): boolean {
  const wanted = archivedFilter(q);
  return wanted === undefined || !!task.archivedAt === wanted;
}

const ms = (iso: string | undefined | null): number => {
  if (!iso) return Number.NEGATIVE_INFINITY;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
};

function matchesStatus(task: Task, q: TaskQuery): boolean {
  if (q.status === 'active') return !task.completed;
  return !wantsCompleted(q) || task.completed;
}

/** `completed_at` absent : la base rend NULL, que ni `>=` ni `<` ne retient. */
function matchesCompletedWindow(task: Task, q: TaskQuery): boolean {
  if (!q.completedSince && !q.completedBefore) return true;
  if (!task.completedAt) return false;
  const at = ms(task.completedAt);
  if (q.completedSince && at < ms(q.completedSince)) return false;
  return !q.completedBefore || at < ms(q.completedBefore);
}

/** Listes d'acceptation : absente, tout passe ; présente, il faut y être. */
function matchesSets(task: Task, q: TaskQuery): boolean {
  const inList = <T,>(list: readonly T[] | undefined, value: T) => !list || list.includes(value);
  return inList(q.categories, task.category ?? '') && inList(q.priorities, task.priority) && inList(q.ids, task.id);
}

/** Sans échéance : NULL en base, hors de toute borne. */
function matchesDeadline(task: Task, q: TaskQuery): boolean {
  if (!q.deadlineFrom && !q.deadlineTo) return true;
  const day = task.deadline ? deadlineDayKey(task.deadline) : '';
  if (!day) return false;
  return (!q.deadlineFrom || day >= q.deadlineFrom) && (!q.deadlineTo || day <= q.deadlineTo);
}

/** Miroir mémoire des filtres que `SupabaseTasksRepository` pousse en SQL. */
export function matchesTaskQuery(task: Task, q: TaskQuery): boolean {
  const searchOk = !q.search || task.name.toLowerCase().includes(q.search.toLowerCase());
  return matchesStatus(task, q) && matchesArchived(task, q) && matchesCompletedWindow(task, q) && searchOk && matchesSets(task, q) && matchesDeadline(task, q);
}

/** Ordre de pagination : `created_at` décroissant, puis `id` décroissant. */
export function compareTaskKeyset(a: Pick<Task, 'id' | 'createdAt'>, b: Pick<Task, 'id' | 'createdAt'>): number {
  const d = ms(b.createdAt) - ms(a.createdAt);
  if (d !== 0 && !Number.isNaN(d)) return d;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/**
 * Trie dans l'ordre de pagination en ne lisant chaque date QU'UNE fois (copie,
 * l'entrée n'est pas mutée). `compareTaskKeyset` dans un `.sort()` reparse deux
 * dates par comparaison : sur quelques milliers de tâches, c'est ce tri qui
 * coûtait, pas le filtre.
 */
export function sortByTaskKeyset<T extends Pick<Task, 'id' | 'createdAt'>>(tasks: readonly T[]): T[] {
  return tasks
    .map((t) => ({ t, at: ms(t.createdAt) }))
    .sort((a, b) => (b.at !== a.at ? (b.at > a.at ? 1 : -1) : a.t.id < b.t.id ? 1 : a.t.id > b.t.id ? -1 : 0))
    .map((x) => x.t);
}

/** Vrai si `task` vient strictement APRÈS le curseur dans l'ordre de pagination. */
export function isAfterCursor(task: Pick<Task, 'id' | 'createdAt'>, cursor: TaskCursor): boolean {
  return compareTaskKeyset(task, { id: cursor.id, createdAt: cursor.createdAt }) > 0;
}

/**
 * Forme canonique, pour une clé React Query stable : deux requêtes qui
 * décrivent le même ensemble partagent le même cache, quel que soit l'ordre
 * des catégories cochées ou la présence de champs `undefined`.
 */
export function normalizeTaskQuery(q: TaskQuery): TaskQuery {
  const out: TaskQuery = {};
  if (q.status) out.status = q.status;
  if (q.archived !== undefined) out.archived = q.archived;
  if (q.completedSince) out.completedSince = q.completedSince;
  if (q.completedBefore) out.completedBefore = q.completedBefore;
  const search = q.search?.trim();
  if (search) out.search = search;
  if (q.categories) out.categories = [...new Set(q.categories)].sort();
  if (q.priorities) out.priorities = [...new Set(q.priorities)].sort((a, b) => a - b);
  if (q.ids) out.ids = [...new Set(q.ids)].sort();
  if (q.deadlineFrom) out.deadlineFrom = q.deadlineFrom;
  if (q.deadlineTo) out.deadlineTo = q.deadlineTo;
  return out;
}

/** Échappe `%`, `_` et `\` pour un motif `ILIKE` qui cherche une sous-chaîne littérale. */
export function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, (c) => `\\${c}`);
}
