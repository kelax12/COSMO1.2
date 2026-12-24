// ═══════════════════════════════════════════════════════════════════
// EVENTS MODULE - Query Keys & Constants
// ═══════════════════════════════════════════════════════════════════

import { EventFilters } from './types';

/**
 * Query keys for React Query cache management
 * 
 * Usage:
 * - eventsKeys.all: Base key for all event queries
 * - eventsKeys.lists(): Key for list queries
 * - eventsKeys.list(filters): Key for filtered list queries
 * - eventsKeys.details(): Base key for detail queries
 * - eventsKeys.detail(id): Key for a specific event
 * - eventsKeys.byTask(taskId): Key for events linked to a task
 */
export const eventsKeys = {
  all: ['events'] as const,
  lists: () => [...eventsKeys.all, 'list'] as const,
  list: (filters: EventFilters) => [...eventsKeys.lists(), filters] as const,
  // Fenêtre temporelle de l'agenda — NICHÉE sous lists() à dessein : ainsi
  // setQueriesData({ queryKey: eventsKeys.lists() }) met à jour le cache complet
  // ET toutes les fenêtres en une passe (optimisme drag-drop préservé), sans
  // toucher detail()/byTask().
  window: (startISO: string, endISO: string) =>
    [...eventsKeys.lists(), 'window', startISO, endISO] as const,
  /** Événements liés à une tâche (V14.2) : sous lists(), patché comme les fenêtres. */
  linkedToTasks: () => [...eventsKeys.lists(), 'linked-to-tasks'] as const,
  count: () => [...eventsKeys.all, 'count'] as const,
  details: () => [...eventsKeys.all, 'detail'] as const,
  detail: (id: string) => [...eventsKeys.details(), id] as const,
  byTask: (taskId: string) => [...eventsKeys.all, 'task', taskId] as const,
  // Agenda d'un membre géré (mode entreprise) — namespace séparé des caches
  // personnels pour ne jamais mélanger les deux agendas.
  member: (userId: string) => [...eventsKeys.all, 'member', userId] as const,
  memberWindow: (userId: string, startISO: string, endISO: string) =>
    [...eventsKeys.all, 'member', userId, 'window', startISO, endISO] as const,
  /** Hors de `member()` : ses caches sont patchés comme des événements, ceux-ci n'en sont pas. */
  memberBusy: (userId: string, startISO: string, endISO: string) =>
    [...eventsKeys.all, 'member-busy', userId, startISO, endISO] as const,
};

/**
 * LocalStorage key for demo mode persistence
 */
export const EVENTS_STORAGE_KEY = 'cosmo_demo_events';
