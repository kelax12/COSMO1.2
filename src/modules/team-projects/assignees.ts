// TEAM-PROJECTS : assignés d'une tâche, écrits par ÉCART et jamais par liste.
// Deux personnes en même temps : la base applique chaque écart à la liste du
// moment (`change_team_task_assignees`, mig. 299), personne n'efface l'autre.

import type { AssigneeChange } from './types';

/** Ce que la personne a ajouté et retiré, entre la liste qu'elle a vue et son choix. */
export const assigneeChange = (seen: readonly string[], chosen: readonly string[]): AssigneeChange => ({
  add: chosen.filter((id) => !seen.includes(id)),
  remove: seen.filter((id) => !chosen.includes(id)),
});

/** Miroir de la mig. 299 : ordre gardé, aucun doublon, un ajout l'emporte sur un retrait. */
export const applyAssigneeChange = (current: readonly string[], { add, remove }: AssigneeChange): string[] =>
  [...new Set([...current, ...add])].filter((id) => add.includes(id) || !remove.includes(id));
