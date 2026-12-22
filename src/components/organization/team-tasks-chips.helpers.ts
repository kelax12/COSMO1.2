// Les filtres actifs de l'onglet Tâches, un par pastille retirable. Logique PURE.
//
// Ceux qu'une vue rapide montre déjà (« Mes tâches », « En retard ») n'ont pas de
// pastille : le bouton enfoncé les dit, « Toutes » les retire.

import { CLEARED_ATTRIBUTE_FILTERS, type OrgTaskFilters } from './task-filters';

export type QuickView = 'all' | 'mine' | 'overdue';

export const quickViewOf = (f: OrgTaskFilters, me?: string): QuickView | null => {
  if (f.status === 'overdue') return f.assignees.length === 0 ? 'overdue' : null;
  if (f.status !== 'open') return null;
  if (f.assignees.length === 0) return 'all';
  return f.assignees.length === 1 && f.assignees[0] === me ? 'mine' : null;
};

/** Tout effacer : périmètre, état et attributs. Le tri, lui, reste. */
export const NEUTRAL_FILTERS: Partial<OrgTaskFilters> = {
  team: '', assignees: [], project: null, status: 'open', q: '', blocked: false, ...CLEARED_ATTRIBUTE_FILTERS,
};

export type ChipKind =
  | 'q' | 'assignee' | 'team' | 'project' | 'status' | 'priorities' | 'due' | 'noDue' | 'category' | 'blocked';

export interface FilterChip {
  kind: ChipKind;
  /** Ce qu'il faut écrire pour retirer CE filtre, et lui seul. */
  clear: Partial<OrgTaskFilters>;
}

export function activeFilterChips(f: OrgTaskFilters, me?: string): FilterChip[] {
  const view = quickViewOf(f, me);
  const chips: FilterChip[] = [];
  const add = (kind: ChipKind, clear: Partial<OrgTaskFilters>) => chips.push({ kind, clear });
  if (f.q.trim()) add('q', { q: '' });
  if (f.assignees.length > 0 && view !== 'mine') add('assignee', { assignees: [] });
  if (f.team) add('team', { team: '' });
  if (f.project) add('project', { project: null });
  if (f.status !== 'open' && view !== 'overdue') add('status', { status: 'open' });
  if (f.priorities.length) add('priorities', { priorities: [] });
  if (f.noDue) add('noDue', { noDue: false });
  else if (f.dueFrom || f.dueTo) add('due', { dueFrom: '', dueTo: '' });
  if (f.category) add('category', { category: null });
  if (f.blocked) add('blocked', { blocked: false });
  return chips;
}
