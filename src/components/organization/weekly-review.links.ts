import { buildOrgLink } from './deep-link.helpers';

/** Adresse de la revue ; le périmètre et la tâche ouverte y sont des paramètres. */
export const reviewPath = (scope = 'base', taskId?: string): string =>
  buildOrgLink('review', taskId ? { task: taskId } : undefined, scope === 'base' ? undefined : { scope });
