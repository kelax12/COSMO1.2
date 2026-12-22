import { describe, it, expect } from 'vitest';
import {
  lockedByQuota,
  resolveOrgRoute,
  resolveOrgTab,
  visibleOrgSections,
} from './org-page.helpers';
import { navEntryOf, ORG_SECTIONS } from './org-sections';

const UUID = '11111111-2222-4333-8444-555555555555';

describe('resolveOrgRoute', () => {
  it('segment inconnu → aperçu', () => {
    expect(resolveOrgRoute('xyz', undefined)).toEqual({ redirect: '/entreprise' });
  });

  it('second segment hors teams ou sans forme d id → la section', () => {
    expect(resolveOrgRoute('members', UUID).redirect).toBe('/entreprise/members');
    expect(resolveOrgRoute('teams', 'pas un id').redirect).toBe('/entreprise/teams');
  });

  it('page d une équipe : pas de redirection, id lu', () => {
    expect(resolveOrgRoute('teams', UUID)).toEqual({ redirect: null, teamId: UUID });
  });

  it('section simple : pas de redirection, pas d équipe', () => {
    expect(resolveOrgRoute('tasks', undefined)).toEqual({ redirect: null, teamId: null });
    expect(resolveOrgRoute(undefined, undefined)).toEqual({ redirect: null, teamId: null });
  });
});

describe('resolveOrgTab', () => {
  const owner = { isOwner: true, canStats: true, canReports: true };
  const member = { isOwner: false, canStats: false, canReports: false };

  it('billing : propriétaire seul', () => {
    expect(resolveOrgTab('billing', owner)).toBe('billing');
    expect(resolveOrgTab('billing', member)).toBe('overview');
  });

  it('pyramid : masqué pour tous', () => {
    expect(resolveOrgTab('pyramid', owner)).toBe('overview');
  });

  it('stats : suit le droit', () => {
    expect(resolveOrgTab('stats', owner)).toBe('stats');
    expect(resolveOrgTab('stats', member)).toBe('overview');
  });

  it('reports : suit le droit, à sa propre adresse ; le reste passe tel quel', () => {
    expect(resolveOrgTab('reports', owner)).toBe('reports');
    expect(resolveOrgTab('reports', member)).toBe('overview');
    expect(resolveOrgTab('tasks', member)).toBe('tasks');
  });
});

describe('visibleOrgSections', () => {
  const ids = (v: Parameters<typeof visibleOrgSections>[1]) => visibleOrgSections(ORG_SECTIONS, v).map((s) => s.id);
  const admin = { canReports: true, isAdmin: true, isOwner: false, overQuota: false };

  it('sept entrées, dans l ordre décidé', () => {
    expect(ids(admin)).toEqual(['overview', 'tasks', 'projects', 'okr', 'teams', 'reports', 'settings']);
  });

  it('Rapports disparaît sans droit d en lire un', () => {
    expect(ids({ ...admin, isAdmin: false, canReports: false })).not.toContain('reports');
  });

  it('au-dessus du quota : restent les sections qui permettent d en sortir', () => {
    expect(ids({ ...admin, overQuota: true })).toEqual(['teams', 'reports', 'settings']);
    expect(ids({ ...admin, isAdmin: false, overQuota: true })).toEqual([]);
  });

  it('au-dessus du quota : Personnes ouverte, la vue Équipes fermée', () => {
    expect(lockedByQuota('members', admin)).toBe(false);
    expect(lockedByQuota('teams', admin)).toBe(true);
    expect(lockedByQuota('billing', admin)).toBe(true);
  });
});

describe('navEntryOf', () => {
  it('Personnes allume Équipes, le reste s allume soi-même', () => {
    expect(navEntryOf('members')).toBe('teams');
    expect(navEntryOf('teams')).toBe('teams');
    expect(navEntryOf('okr')).toBe('okr');
  });
});
