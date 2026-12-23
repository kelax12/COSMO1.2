import { buildOrgLink } from './deep-link.helpers';

/** Revue de la semaine masquée (pas supprimée) : `true` rétablit ses entrées et sa page. */
export const WEEKLY_REVIEW_ENABLED: boolean = false;

export const offersWeeklyReview = (isAdmin: boolean): boolean => WEEKLY_REVIEW_ENABLED && isAdmin;

/** Adresse de la revue ; le périmètre et la tâche ouverte y sont des paramètres. */
export const reviewPath = (scope = 'base', taskId?: string): string =>
  buildOrgLink('review', taskId ? { task: taskId } : undefined, scope === 'base' ? undefined : { scope });
