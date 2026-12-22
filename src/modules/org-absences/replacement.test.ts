import { describe, expect, it } from 'vitest';
import type { OrgMember } from '@/modules/organizations/types';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { initialChoices, rankReplacements, seesProject, suggestReplacement, type ReplacementContext } from './replacement';
import type { CoverItem } from './types';

const member = (userId: string, extra: Partial<OrgMember> = {}): OrgMember => ({
  orgId: 'o', userId, role: 'member', managerId: null, joinedAt: '', displayName: userId, ...extra,
} as OrgMember);
const item = (extra: Partial<CoverItem> = {}): CoverItem => ({
  key: 'task:t', kind: 'task', id: 't', name: 't', projectId: 'p', day: '2027-01-04', overdue: false, others: [], ...extra,
});
const onProject = (...ids: string[]) => [{ projectId: 'p', assigneeIds: ids } as unknown as TeamTask];
const inTeam = (teamId: string, ...ids: string[]) =>
  ids.map((userId) => ({ teamId, userId, orgId: 'o' }) as unknown as ReplacementContext['teamMembers'][number]);

const ctx = (extra: Partial<ReplacementContext> = {}): ReplacementContext => ({
  absentId: 'a', startDay: '2026-12-30',
  members: [member('a'), member('b'), member('c'), member('d')],
  teamMembers: inTeam('eq', 'a', 'd'),
  projects: [{ id: 'p', teamId: null, ownerId: null } as TeamProject],
  projectMembers: [], projectTeams: [], openTasks: onProject('a', 'b', 'c'),
  openCounts: new Map([['b', 5], ['c', 2]]), absences: [], canAssign: () => true, ...extra,
});
const away = (userId: string, startDay: string, endDay: string) =>
  ({ id: userId, orgId: 'o', userId, startDay, endDay, coverRequestedAt: null });

describe('suggestReplacement', () => {
  it('même projet, la moins chargée', () => {
    expect(suggestReplacement(item(), ctx())?.userId).toBe('c');
  });

  it('écarte un remplaçant absent ce jour-là, pas un autre jour', () => {
    expect(suggestReplacement(item(), ctx({ absences: [away('c', '2027-01-04', '2027-01-04')] }))?.userId).toBe('b');
    expect(suggestReplacement(item(), ctx({ absences: [away('c', '2027-01-05', '2027-01-06')] }))?.userId).toBe('c');
  });

  it('retard : la présence se juge au premier jour de l’absence', () => {
    const late = item({ day: '2026-12-01', overdue: true });
    expect(suggestReplacement(late, ctx({ absences: [away('c', '2026-12-30', '2026-12-30')] }))?.userId).toBe('b');
  });

  it('personne sur le projet : même équipe', () => {
    expect(suggestReplacement(item(), ctx({ openTasks: onProject('a') }))?.userId).toBe('d');
  });

  it('seule dans son équipe et sur son projet : aucune proposition', () => {
    expect(suggestReplacement(item(), ctx({ openTasks: onProject('a'), teamMembers: inTeam('eq', 'a') }))).toBeNull();
  });

  it('écarte suspendu, expiré, lecteur du projet et hors portée', () => {
    const members = [member('a'), member('b', { suspendedAt: 'x' }), member('c', { accessExpiresAt: '2020-01-01T00:00:00Z' }), member('e')];
    expect(rankReplacements(item(), ctx({ members }))).toEqual([]);
    const viewer = [{ projectId: 'p', userId: 'c', role: 'viewer' } as ReplacementContext['projectMembers'][number]];
    expect(suggestReplacement(item(), ctx({ projectMembers: viewer }))?.userId).toBe('b');
    expect(suggestReplacement(item(), ctx({ canAssign: (id) => id === 'b' }))?.userId).toBe('b');
  });

  it('n’envoie pas une tâche à qui ne voit pas le projet', () => {
    const projects = [{ id: 'p', teamId: 'eq2', ownerId: null } as TeamProject];
    expect(suggestReplacement(item(), ctx({ projects }))).toBeNull();
    expect(suggestReplacement(item(), ctx({ projects, teamMembers: inTeam('eq2', 'b') }))?.userId).toBe('b');
    const projectTeams = [{ projectId: 'p', teamId: 'eq3' } as ReplacementContext['projectTeams'][number]];
    expect(suggestReplacement(item(), ctx({ projects, projectTeams, teamMembers: inTeam('eq3', 'c') }))?.userId).toBe('c');
  });

  it('égalité : ordre alphabétique', () => {
    expect(rankReplacements(item(), ctx({ openCounts: new Map() })).map((m) => m.userId)).toEqual(['b', 'c']);
  });
});

describe('seesProject', () => {
  const projects = [{ id: 'p', teamId: 'eq2', ownerId: 'b' } as TeamProject];
  const sees = (userId: string, extra: Partial<ReplacementContext> = {}) => {
    const c = ctx({ projects, ...extra });
    return seesProject(c, c.members.find((m) => m.userId === userId) ?? member(userId), 'p');
  };

  it('être responsable n’ouvre pas la lecture ; administrateur ou membre du projet, si', () => {
    expect(sees('b')).toBe(false);
    expect(sees('b', { members: [member('b', { role: 'admin' })] })).toBe(true);
    const projectMembers = [{ projectId: 'p', userId: 'b', role: 'viewer' } as ReplacementContext['projectMembers'][number]];
    expect(sees('b', { projectMembers })).toBe(true);
  });

  it('encadrer, à tout niveau, une personne de l’équipe ouvre la lecture', () => {
    const members = [member('b'), member('c', { managerId: 'b' }), member('d', { managerId: 'c' })];
    const teamMembers = inTeam('eq2', 'd');
    expect(sees('b', { members, teamMembers })).toBe(true);
    expect(sees('d', { members, teamMembers: inTeam('eq2', 'b') })).toBe(false);
  });
});

describe('initialChoices', () => {
  it('compte ce qui vient d’être donné', () => {
    const items = ['1', '2', '3'].map((id) => item({ key: id, id }));
    const got = initialChoices(items, ctx({ openCounts: new Map([['b', 1], ['c', 0]]) }), () => true);
    expect(Object.values(got)).toEqual([
      { type: 'person', userId: 'c' }, { type: 'person', userId: 'b' }, { type: 'person', userId: 'c' },
    ]);
  });

  it('tâche partagée : laissée si l’autre est là, proposée s’il est absent aussi', () => {
    const shared = item({ others: ['b'] });
    expect(initialChoices([shared], ctx(), () => true)).toEqual({ 'task:t': { type: 'leave' } });
    const both = ctx({ absences: [away('b', '2027-01-01', '2027-01-10')] });
    expect(initialChoices([shared], both, () => true)).toEqual({ 'task:t': { type: 'person', userId: 'c' } });
  });

  it('sans droit : demandé aux administrateurs', () => {
    expect(initialChoices([item()], ctx(), () => false)).toEqual({ 'task:t': { type: 'request' } });
  });
});
