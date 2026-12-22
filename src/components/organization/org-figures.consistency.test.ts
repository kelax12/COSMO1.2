// Un même chiffre doit être le même d'un écran à l'autre (audit 2026-12-22).
// Chaque bloc confronte les calculs de deux écrans sur les MÊMES données.
import { describe, expect, it } from 'vitest';
import type { KRProjectLink, TeamOKR } from '@/modules/team-okrs';
import type { TeamProject, TeamProjectTaskStats, TeamTask } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import { aggregateReports, buildDayPayload, withLiveDay } from '@/modules/org-reports';
import { okrRows, riskyProjects, teamLoad } from './apercu-team.helpers';
import { workloadTone } from './my-work.helpers';
import { okrRatioPercent } from './okr-execution.helpers';
import { memberWorkload, okrBreakdown, overallOkrProgress } from './team-stats.helpers';
import { averageOkrProgress } from './team-page.helpers';
import { buildWeeklyReview } from './weekly-review.helpers';

// Mardi 22 décembre 2026, midi.
const NOW = new Date(2026, 11, 22, 12);
const at = (day: number) => new Date(2026, 11, day, 10).toISOString();

const member = (userId: string) => ({ userId, displayName: userId, role: 'member', managerId: null } as OrgMember);
const members = [member('a'), member('b')];
const task = (id: string, p: Partial<TeamTask> = {}) =>
  ({
    id, name: id, orgId: 'o', projectId: 'p1', priority: 3, deadline: '', assigneeIds: [], createdBy: 'a',
    completed: false, completedAt: null, createdAt: at(1), ...p,
  } as TeamTask);

describe('OKR : même avancement partout', () => {
  const kr = (id: string, currentValue: number, p: Record<string, unknown> = {}) =>
    ({ id, title: id, currentValue, targetValue: 100, completed: false, weight: 1, ...p });
  const okr = (id: string, keyResults: unknown[]) =>
    ({ id, title: id, teamIds: ['t'], keyResults } as unknown as TeamOKR);
  const okrs = [
    // Pondéré : (100*3 + 0*1) / 4 = 75, et non 50.
    okr('o1', [kr('k1', 100, { weight: 3 }), kr('k2', 0)]),
    // Relié à un projet : 1 tâche sur 4, et non la valeur saisie.
    okr('o2', [kr('k3', 90, { progressMode: 'tasks' })]),
    okr('o3', [kr('k4', 40), kr('k5', 40), kr('k6', 40)]),
  ];
  const exec = {
    links: [{ krId: 'k3', projectId: 'p1' }] as KRProjectLink[],
    statsById: new Map([['p1', { projectId: 'p1', completed: 1, total: 4 } as TeamProjectTaskStats]]),
  };
  const card = new Map(okrs.map((o) => [o.id, okrRatioPercent(o.keyResults, exec.links, exec.statsById)]));
  const mean = Math.round([...card.values()].reduce((s, v) => s + v, 0) / card.size);

  it('Aperçu, Statistiques et page d’équipe reprennent le chiffre de la carte OKR', () => {
    for (const row of okrRows(okrs, false, exec, NOW)) expect(row.progress).toBe(card.get(row.okr.id));
    for (const row of okrBreakdown(okrs, exec)) expect(row.progress).toBe(card.get(row.id));
  });

  it('la moyenne est la même aux trois endroits : moyenne des cartes', () => {
    const rows = okrRows(okrs, false, exec, NOW);
    const apercu = Math.round(rows.reduce((s, r) => s + r.progress, 0) / rows.length);
    expect(apercu).toBe(mean);
    expect(overallOkrProgress(okrs, exec)).toBe(mean);
    expect(averageOkrProgress(okrs, exec)).toBe(mean);
  });
});

describe('charge : capacité de 35 h partout', () => {
  const open = [
    task('t1', { assigneeIds: ['a'], deadline: '2026-12-23', estimatedTime: 240 }),
    task('t2', { assigneeIds: ['b'], deadline: '2026-12-23', estimatedTime: 30 }),
    task('t3', { assigneeIds: ['a'], deadline: '2027-02-01', estimatedTime: 9000 }),
  ];

  it('4 h de travail ne sont pas une surcharge, ni en Statistiques ni en Revue', () => {
    const rows = memberWorkload(open, members, NOW);
    expect(workloadTone(rows.find((r) => r.userId === 'a')!.loadPercent)).toBe('normal');
    expect(buildWeeklyReview(open, members, [], NOW).overloaded).toEqual([]);
  });

  it('Aperçu et Statistiques comptent les mêmes heures', () => {
    const apercu = new Map(teamLoad(members, open, NOW).map((l) => [l.member.userId, [l.minutes, l.percent]]));
    for (const row of memberWorkload(open, members, NOW)) {
      expect([row.estimatedMinutes, row.loadPercent]).toEqual(apercu.get(row.userId));
    }
  });

  it('au-delà de 35 h : surcharge aux deux endroits', () => {
    const heavy = [task('h', { assigneeIds: ['a'], deadline: '2026-12-24', estimatedTime: 36 * 60 })];
    expect(workloadTone(memberWorkload(heavy, members, NOW)[0].loadPercent)).toBe('over');
    expect(buildWeeklyReview(heavy, members, [], NOW).overloaded.map((m) => m.userId)).toEqual(['a']);
  });
});

describe('tâches terminées : la Revue et les Rapports comptent pareil', () => {
  const tasks = [
    task('lundi', { completed: true, completedAt: at(21), assigneeIds: ['a'] }),
    task('ce-matin', { completed: true, completedAt: at(22), assigneeIds: ['b'] }),
    task('semaine-passee', { completed: true, completedAt: at(18), assigneeIds: ['a'] }),
    task('ouverte'),
  ];

  it('la semaine en cours inclut aujourd’hui, comptée en direct', () => {
    const today = buildDayPayload('2026-12-22', { kind: 'org' }, {
      tasks, projects: [], teams: [], teamMembers: [], okrs: [], members,
    });
    const frozen = buildDayPayload('2026-12-21', { kind: 'org' }, {
      tasks, projects: [], teams: [], teamMembers: [], okrs: [], members,
    });
    const report = aggregateReports(
      withLiveDay([{ day: '2026-12-21', payload: frozen }], { day: '2026-12-22', payload: today }),
      '2026-12-21', '2026-12-27',
    );
    expect(report.tasks).toHaveLength(2);
    expect(buildWeeklyReview(tasks, members, [], NOW).completedThisWeek).toBe(report.tasks.length);
  });

  it('une journée close reste figée : le direct ne la remplace pas', () => {
    const empty = buildDayPayload('2026-12-21', { kind: 'org' }, {
      tasks: [], projects: [], teams: [], teamMembers: [], okrs: [], members,
    });
    const frozen = [{ day: '2026-12-22', payload: empty }];
    const live = buildDayPayload('2026-12-22', { kind: 'org' }, {
      tasks, projects: [], teams: [], teamMembers: [], okrs: [], members,
    });
    expect(withLiveDay(frozen, { day: '2026-12-22', payload: live })).toEqual(frozen);
  });
});

describe('projets à risque', () => {
  const project = (id: string, p: Partial<TeamProject> = {}) => ({ id, name: id, health: null, ...p } as TeamProject);
  const late = (projectId: string, n: number) =>
    Array.from({ length: n }, (_, i) => task(`${projectId}-late-${i}`, { projectId, deadline: '2026-12-01' }));
  const onTime = (projectId: string, n: number) =>
    Array.from({ length: n }, (_, i) => task(`${projectId}-ok-${i}`, { projectId, deadline: '2027-01-15' }));
  const ids = (projects: TeamProject[], open: TeamTask[]) => riskyProjects(projects, open, NOW).map((r) => r.project.id);

  it('une seule tâche en retard sur peu de tâches ne suffit pas', () => {
    expect(ids([project('p')], [...late('p', 1), ...onTime('p', 3)])).toEqual([]);
    expect(ids([project('p')], [...late('p', 1), ...onTime('p', 5)])).toEqual([]);
  });

  it('2 retards, ou 20 % de retards sur 5 tâches ouvertes ou plus', () => {
    expect(ids([project('p')], late('p', 2))).toEqual(['p']);
    expect(ids([project('p')], [...late('p', 1), ...onTime('p', 4)])).toEqual(['p']);
  });

  it('date de fin dépassée (sauf projet terminé), ou santé déclarée', () => {
    expect(ids([project('p', { dueDate: '2026-12-21' })], [])).toEqual(['p']);
    expect(ids([project('p', { dueDate: '2026-12-22' })], [])).toEqual([]);
    expect(ids([project('p', { dueDate: '2026-12-01', status: 'done' })], [])).toEqual([]);
    expect(ids([project('p', { health: 'at_risk' })], [])).toEqual(['p']);
    expect(ids([project('p', { health: 'off_track' })], [])).toEqual(['p']);
  });
});
