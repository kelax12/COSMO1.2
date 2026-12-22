import { priorityLabelOf } from './team-projects.helpers';

/** « 1 · Critique » : les mots de l'app (`priority.dotPn`), sans le « P ». */
export const priorityWordsOf = (priority: number): string => priorityLabelOf(priority).replace(/^P(?=\d)/, '');
