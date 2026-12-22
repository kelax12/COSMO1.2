import { describe, it, expect } from 'vitest';
import { readTaskFilters } from './task-filters';
import { activeFilterChips, quickViewOf } from './team-tasks-chips.helpers';

const read = (query: string) => readTaskFilters(new URLSearchParams(query), 'open');

describe('vues rapides et pastilles', () => {
  it('l état nu est « Toutes », sans pastille', () => {
    expect(quickViewOf(read(''), 'me')).toBe('all');
    expect(activeFilterChips(read(''), 'me')).toEqual([]);
  });

  it('« Mes tâches » et « En retard » ne doublent pas leur bouton d une pastille', () => {
    expect(quickViewOf(read('fAssignee=me'), 'me')).toBe('mine');
    expect(activeFilterChips(read('fAssignee=me'), 'me')).toEqual([]);
    expect(quickViewOf(read('fStatus=overdue'), 'me')).toBe('overdue');
    expect(activeFilterChips(read('fStatus=overdue'), 'me')).toEqual([]);
  });

  it('chaque filtre a sa pastille, qui ne retire que lui', () => {
    const filters = read('fAssignee=autre&fTeam=org&fPrio=1,2&fDueFrom=2026-09-01&fCat=c1&fBlocked=1&fQ=x&fStatus=doneThisWeek');
    expect(quickViewOf(filters, 'me')).toBeNull();
    const chips = activeFilterChips(filters, 'me');
    expect(chips.map((c) => c.kind)).toEqual(['q', 'assignee', 'team', 'status', 'priorities', 'due', 'category', 'blocked']);
    expect(chips.find((c) => c.kind === 'team')?.clear).toEqual({ team: '' });
  });
});
