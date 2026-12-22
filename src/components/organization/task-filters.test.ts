import { describe, expect, it } from 'vitest';
import {
  readTaskFilters, writeTaskFilters, hasActiveTaskFilter, matchesScope, TASK_FILTER_PARAMS, type OrgTaskFilters,
} from './task-filters';

const BASE: OrgTaskFilters = {
  team: '', assignees: [], project: null, status: 'open', q: '',
  priorities: [], dueFrom: '', dueTo: '', noDue: false, category: null,
  group: 'deadline', blocked: false,
};

describe('task-filters — filtre « bloquée » (fBlocked)', () => {
  it('absent de l URL : lu à false', () => {
    const f = readTaskFilters(new URLSearchParams(), 'open');
    expect(f.blocked).toBe(false);
  });

  it('`fBlocked=1` est lu à true, toute autre valeur reste false', () => {
    expect(readTaskFilters(new URLSearchParams('fBlocked=1'), 'open').blocked).toBe(true);
    expect(readTaskFilters(new URLSearchParams('fBlocked=true'), 'open').blocked).toBe(false);
    expect(readTaskFilters(new URLSearchParams('fBlocked=0'), 'open').blocked).toBe(false);
  });

  it('écrit `fBlocked=1` seulement quand actif, jamais sinon', () => {
    const on = writeTaskFilters(new URLSearchParams(), { ...BASE, blocked: true }, 'open');
    expect(on.get(TASK_FILTER_PARAMS.blocked)).toBe('1');
    const off = writeTaskFilters(new URLSearchParams(), { ...BASE, blocked: false }, 'open');
    expect(off.get(TASK_FILTER_PARAMS.blocked)).toBeNull();
  });

  it('aller-retour fidèle', () => {
    const f = { ...BASE, blocked: true };
    const params = writeTaskFilters(new URLSearchParams(), f, 'open');
    expect(readTaskFilters(params, 'open')).toEqual(f);
  });

  it('compte comme un filtre actif', () => {
    expect(hasActiveTaskFilter({ ...BASE, blocked: true }, 'open')).toBe(true);
    expect(hasActiveTaskFilter(BASE, 'open')).toBe(false);
  });
});

describe('task-filters, plusieurs personnes (fAssignee)', () => {
  it('lit une ancienne adresse à une seule personne, et plusieurs sans doublon ni valeur hostile', () => {
    expect(readTaskFilters(new URLSearchParams('fAssignee=u1'), 'open').assignees).toEqual(['u1']);
    expect(readTaskFilters(new URLSearchParams('fAssignee=u1,u2,u1,<b>,'), 'open').assignees).toEqual(['u1', 'u2']);
  });

  it('aller-retour fidèle, et rien dans l’adresse quand personne n’est choisi', () => {
    const f = { ...BASE, assignees: ['u1', 'u2'] };
    expect(readTaskFilters(writeTaskFilters(new URLSearchParams(), f, 'open'), 'open')).toEqual(f);
    expect(writeTaskFilters(new URLSearchParams('fAssignee=u1'), BASE, 'open').get('fAssignee')).toBeNull();
  });

  it('retient une tâche dès qu’une des personnes choisies y est assignée', () => {
    const scope = { team: '', assignees: ['u1', 'u2'] };
    expect(matchesScope({ assigneeIds: ['u2'], projectId: 'p' }, scope, () => null)).toBe(true);
    expect(matchesScope({ assigneeIds: ['u3'], projectId: 'p' }, scope, () => null)).toBe(false);
  });
});
