import { describe, it, expect } from 'vitest';
import type { TeamTask, TeamTaskActivity } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import { buildWeeklyReview, projectRisks, reviewWindow } from './weekly-review.helpers';
import type { TeamProject } from '@/modules/team-projects';
import { riskLine, type ReviewT } from './weekly-review-facts';
import { ensureNamespaces } from '@/i18n/catalog';
import { getTranslator } from '@/i18n/useT';

// Mercredi 15 juillet 2026, midi. La semaine courante va donc du lundi 13 au
// dimanche 19 ; la précédente du lundi 6 au dimanche 12.
const NOW = new Date('2026-07-15T12:00:00Z');
const iso = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * 86400000).toISOString();

const task = (over: Partial<TeamTask>): TeamTask => ({
  id: 't1', orgId: 'o', projectId: 'p1', name: 'T', priority: 3,
  deadline: '', estimatedTime: 60, assigneeIds: ['u1'], createdBy: 'u1',
  completed: false, status: 'todo', completedAt: null, createdAt: iso(30), updatedAt: iso(1),
  ...over,
});

const entry = (over: Partial<TeamTaskActivity>): TeamTaskActivity => ({
  id: 'a1', taskId: 't1', orgId: 'o', actorId: 'u1',
  field: 'deadline', oldValue: '2026-07-14', newValue: '2026-07-28',
  createdAt: iso(1),
  ...over,
});

/** Tâche terminée il y a `daysAgo` jours : c'est `completedAt` que compte la revue. */
const done = (id: string, daysAgo: number): TeamTask =>
  task({ id, completed: true, status: 'done', completedAt: iso(daysAgo) });

const members: OrgMember[] = [
  { userId: 'u1', displayName: 'Marie Dupont', role: 'member', managerId: null } as OrgMember,
  { userId: 'u2', displayName: 'Jean Martin', role: 'member', managerId: null } as OrgMember,
];

describe('reviewWindow', () => {
  it('découpe deux semaines lundi→dimanche', () => {
    const w = reviewWindow(NOW);
    // Lundi 13 juillet 2026 (le mercredi 15 en fait partie).
    expect(w.thisWeekStart.getDate()).toBe(13);
    expect(w.lastWeekStart.getDate()).toBe(6);
  });

  it("démarre la semaine le lundi quelle que soit la locale de l'utilisateur", () => {
    // Codé en dur, comme `weekBuckets` : dériver le début de semaine de la
    // locale ferait démarrer la semaine le dimanche en anglais et changerait
    // les CHIFFRES d'un membre de l'équipe à l'autre.
    expect(reviewWindow(NOW).thisWeekStart.getDay()).toBe(1);
  });
});

describe('buildWeeklyReview — avancée (lue sur les tâches terminées)', () => {
  it('compte les tâches terminées de chaque semaine', () => {
    const r = buildWeeklyReview([done('a', 1), done('b', 2), done('c', 7)], members, [], NOW);
    expect(r.completedThisWeek).toBe(2);
    expect(r.completedLastWeek).toBe(1);
  });

  // NOW est un mercredi : lundi à mercredi des deux semaines, rien de plus.
  it('compare une semaine commencée au même nombre de jours de la précédente', () => {
    const r = buildWeeklyReview([done('a', 1), done('lundi', 9), done('mercredi', 7), done('jeudi', 6), done('vendredi', 5)], members, [], NOW);
    expect(r.completedThisWeek).toBe(1);
    expect(r.completedLastWeek).toBe(2);
  });

  // Même définition que les Rapports : le journal ne compte pas.
  it('une tâche rouverte ne compte plus, même journalisée', () => {
    const log = [entry({ field: 'status', oldValue: 'in_progress', newValue: 'done' })];
    expect(buildWeeklyReview([task({})], members, log, NOW).completedThisWeek).toBe(0);
  });
});

describe('buildWeeklyReview — dérapages', () => {
  const tasks = [task({ id: 't1', name: 'Refonte' })];

  it('retient une échéance REPOUSSÉE', () => {
    const r = buildWeeklyReview(tasks, members, [entry({})], NOW);
    expect(r.slipped).toEqual([
      { taskId: 't1', name: 'Refonte', from: '2026-07-14', to: '2026-07-28' },
    ]);
  });

  it("ignore une échéance AVANCÉE — ce n'est pas un dérapage", () => {
    const advanced = entry({ oldValue: '2026-07-28', newValue: '2026-07-14' });
    expect(buildWeeklyReview(tasks, members, [advanced], NOW).slipped).toEqual([]);
  });

  it('ignore les champs autres que la deadline', () => {
    const renamed = entry({ field: 'priority', oldValue: '3', newValue: '5' });
    expect(buildWeeklyReview(tasks, members, [renamed], NOW).slipped).toEqual([]);
  });

  it("ignore une échéance POSÉE sur une tâche qui n'en avait pas", () => {
    // `null → date` n'est pas un report : c'est une planification.
    const added = entry({ oldValue: null, newValue: '2026-07-28' });
    expect(buildWeeklyReview(tasks, members, [added], NOW).slipped).toEqual([]);
  });

  it('ignore les entrées hors de la fenêtre de revue', () => {
    const old = entry({ createdAt: iso(20) });
    expect(buildWeeklyReview(tasks, members, [old], NOW).slipped).toEqual([]);
  });

  it("ignore une entrée dont la tâche n'est plus visible", () => {
    // Tâche supprimée depuis, ou hors périmètre du lecteur : afficher un
    // dérapage sans pouvoir l'ouvrir serait une impasse.
    const orphan = entry({ taskId: 'disparue' });
    expect(buildWeeklyReview(tasks, members, [orphan], NOW).slipped).toEqual([]);
  });

  it('ne compte quun seul dérapage par tâche, le plus récent', () => {
    const entries = [
      entry({ id: 'a2', oldValue: '2026-07-21', newValue: '2026-07-28', createdAt: iso(1) }),
      entry({ id: 'a1', oldValue: '2026-07-14', newValue: '2026-07-21', createdAt: iso(3) }),
    ];
    const r = buildWeeklyReview(tasks, members, entries, NOW);
    expect(r.slipped).toHaveLength(1);
    expect(r.slipped[0].to).toBe('2026-07-28');
  });
});

describe('buildWeeklyReview — tension et arbitrages', () => {
  it('ne retient que les membres en surcharge', () => {
    const tasks = [
      task({ id: 'a', assigneeIds: ['u1'], estimatedTime: 36 * 60, deadline: '2026-07-16' }),
      task({ id: 'b', assigneeIds: ['u2'], estimatedTime: 60 }),
      task({ id: 'c', assigneeIds: ['u2'], estimatedTime: 60 }),
    ];
    const r = buildWeeklyReview(tasks, members, [], NOW);
    expect(r.overloaded.map((m) => m.userId)).toEqual(['u1']);
  });

  it('liste les tâches en retard, les plus anciennes en premier', () => {
    const tasks = [
      task({ id: 'recent', deadline: '2026-07-13' }),
      task({ id: 'ancienne', deadline: '2026-06-01' }),
      task({ id: 'aujourdhui', deadline: '2026-07-15' }),
      task({ id: 'faite', deadline: '2026-06-02', completed: true, completedAt: iso(1) }),
    ];
    const r = buildWeeklyReview(tasks, members, [], NOW);
    expect(r.needsArbitration.map((t) => t.id)).toEqual(['ancienne', 'recent']);
  });

  it('borne la liste d\'arbitrages — une revue propose des décisions, pas un export', () => {
    const tasks = Array.from({ length: 40 }, (_, i) =>
      task({ id: `t${i}`, deadline: '2026-06-01' }),
    );
    expect(buildWeeklyReview(tasks, members, [], NOW).needsArbitration).toHaveLength(10);
  });

  it('rend une revue vide sans données, sans planter', () => {
    const r = buildWeeklyReview([], [], [], NOW);
    expect(r).toEqual({
      completedThisWeek: 0,
      completedLastWeek: 0,
      slipped: [],
      overloaded: [],
      needsArbitration: [],
    });
  });
});

// ─── Périmètre et résumé enregistré (audit du 2026-09-24) ─────────────
import { scopeReview, reviewSummary } from './weekly-review.helpers';

describe('scopeReview — revue par équipe ou par projet', () => {
  const tasks = [
    task({ id: 'a', projectId: 'p1', assigneeIds: ['u1'] }),
    task({ id: 'b', projectId: 'p2', assigneeIds: ['u2'] }),
  ];
  const teamsOfProject = (projectId: string) => new Set(projectId === 'p1' ? ['T1'] : ['T2']);
  const memberships = [{ teamId: 'T1', userId: 'u1' }, { teamId: 'T2', userId: 'u2' }];

  it('le périmètre de base ne change rien', () => {
    const out = scopeReview({ scope: { kind: 'base' }, tasks, members, memberships, teamsOfProject });
    expect(out.tasks).toBe(tasks);
    expect(out.members).toBe(members);
  });

  it('une équipe : ses projets et ses membres', () => {
    const out = scopeReview({ scope: { kind: 'team', teamId: 'T1' }, tasks, members, memberships, teamsOfProject });
    expect(out.tasks.map((t) => t.id)).toEqual(['a']);
    expect(out.members.map((m) => m.userId)).toEqual(['u1']);
  });

  it('un projet : ses tâches et ses assignés', () => {
    const out = scopeReview({ scope: { kind: 'project', projectId: 'p2' }, tasks, members, memberships, teamsOfProject });
    expect(out.tasks.map((t) => t.id)).toEqual(['b']);
    expect(out.members.map((m) => m.userId)).toEqual(['u2']);
  });

  it('le résumé enregistré ne contient que des nombres', () => {
    const summary = reviewSummary(buildWeeklyReview(tasks, members, [], NOW));
    expect(Object.values(summary).every((v) => typeof v === 'number')).toBe(true);
  });
});

describe('projectRisks — la règle unique « à risque »', () => {
  const project = (id: string, over: Partial<TeamProject> = {}) =>
    ({ id, name: id, status: 'in_progress', ...over }) as TeamProject;

  it('sépare ceux qui dérapent de ceux qui tiennent, sans les projets finis ni archivés', () => {
    const late = [1, 2].map((n) => task({ id: `l${n}`, projectId: 'p1', deadline: '2026-07-01' }));
    const out = projectRisks(
      [project('p1'), project('p2'), project('fini', { status: 'done' }), project('vieux', { archivedAt: iso(30) })],
      late,
      NOW,
    );
    expect(out.atRisk.map((r) => [r.project.id, r.overdue])).toEqual([['p1', 2]]);
    expect(out.holding).toBe(1);
  });
});

describe('riskLine — une santé ne s’écrit que si elle est déclarée', () => {
  let i18n: ReviewT;
  const project = (name: string, over: Partial<TeamProject> = {}) =>
    ({ id: name, name, status: 'in_progress', ...over }) as TeamProject;
  const line = (over: Partial<TeamProject>, overdue: number, endPassed = false) =>
    riskLine(i18n, { project: project('P', over), overdue, endPassed });

  it('écrit la santé déclarée sous son vrai libellé, sinon le fait seul', async () => {
    await ensureNamespaces(['orgAdmin', 'portfolio'], 'fr');
    i18n = getTranslator('orgAdmin', 'fr') as ReviewT;
    const pf = getTranslator('portfolio', 'fr');
    const label = (h: 'on_track' | 'at_risk' | 'off_track') => pf.t(`health.${h}`);
    expect(line({ health: 'off_track' }, 1)).toBe(`P : ${label('off_track')}, 1 tâche en retard`);
    expect(line({ health: 'on_track' }, 2)).toBe(`P : ${label('on_track')}, 2 tâches en retard`);
    expect(line({}, 2)).toBe('P : 2 tâches en retard');
    expect(line({}, 0, true)).toBe('P : fin dépassée');
    expect(line({ health: 'at_risk' }, 0)).toBe(`P : ${label('at_risk')}`);
  });

  it('les plus graves en tête : en difficulté, à risque, puis par retards', () => {
    const late = (p: string, n: number) =>
      Array.from({ length: n }, (_, i) => task({ id: `${p}${i}`, projectId: p, deadline: '2026-07-01' }));
    const out = projectRisks(
      [project('a'), project('b', { health: 'at_risk' }), project('c', { health: 'off_track' }), project('d', { dueDate: '2026-07-01' })],
      [...late('a', 3)],
      NOW,
    );
    expect(out.atRisk.map((r) => r.project.id)).toEqual(['c', 'b', 'a', 'd']);
    expect(out.atRisk[3].endPassed).toBe(true);
  });
});
