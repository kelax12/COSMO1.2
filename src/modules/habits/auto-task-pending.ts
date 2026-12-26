// Tâches du jour réservées mais pas encore écrites.
//
// Le jour est réservé AVANT la création (`claimDay`) : sans trace, une création
// ratée ou un onglet fermé entre les deux perdait la tâche du jour. L'identifiant
// est tiré d'avance : la reprise retrouve une tâche déjà écrite au lieu de la doubler.
// Identifiants et jour seulement, jamais un nom.
import { readJsonArray, writeJsonOrThrow } from '@/lib/safe-json';

const KEY = 'cosmo_habit_auto_pending_v1';
/** Laisse finir un autre onglet, et évite de relancer un échec en boucle. */
const RETRY_AFTER_MS = 60_000;

export interface PendingAutoTask {
  habitId: string;
  day: string;
  taskId: string;
  /** Dernière tentative (ms). */
  at: number;
}

const read = (): PendingAutoTask[] => readJsonArray<PendingAutoTask>(KEY) ?? [];
const write = (rows: PendingAutoTask[]): void => {
  try { writeJsonOrThrow(KEY, rows); } catch { /* stockage indisponible : pas de reprise */ }
};

/** Note (ou renote) la tentative ; les jours passés s'effacent au passage. */
export function markPending(habitId: string, day: string, taskId: string): void {
  write([
    ...read().filter((r) => r.day === day && r.habitId !== habitId),
    { habitId, day, taskId, at: Date.now() },
  ]);
}

export function clearPending(taskId: string): void {
  write(read().filter((r) => r.taskId !== taskId));
}

/** À reprendre aujourd'hui : la dernière tentative est assez vieille. */
export function pendingToRetry(day: string): PendingAutoTask[] {
  return read().filter((r) => r.day === day && Date.now() - r.at >= RETRY_AFTER_MS);
}
