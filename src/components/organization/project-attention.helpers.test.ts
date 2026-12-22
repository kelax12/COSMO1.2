import { describe, it, expect } from 'vitest';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import {
  compareBySeverity, projectFacts,
} from './project-attention.helpers';
import { sortProjects } from './portfolio.helpers';

// Mardi 22 décembre 2026 : la semaine commence le lundi 21.
const NOW = new Date(2026, 11, 22, 12, 0, 0);

const project = (id: string, over: Partial<TeamProject> = {}): TeamProject => ({
  id, orgId: 'o', name: id, color: 'blue', createdBy: null, createdAt: '2026-01-01T00:00:00Z', ...over,
});

const task = (over: Partial<TeamTask>): TeamTask =>
  ({ id: Math.random().toString(), projectId: 'p', name: 't', completed: false, ...over }) as TeamTask;

describe('projectFacts', () => {
  it('compte retards et prochaine échéance', () => {
    const facts = projectFacts('p', [
      task({ deadline: '2026-12-21' }),
      task({ deadline: '2026-12-26', name: 'Plus tard' }),
      task({ deadline: '2026-12-22', name: 'Aujourd’hui' }),
      task({ completed: true, completedAt: '2026-12-20T10:00:00Z' }),
      task({ completed: true, completedAt: '2026-11-01T10:00:00Z' }),
      task({ projectId: 'autre', deadline: '2026-12-01' }),
    ], undefined, NOW);
    expect(facts).toEqual({ open: 3, overdue: 1, next: { date: '2026-12-22', name: 'Aujourd’hui' } });
  });

  it('préfère les compteurs du serveur, même hors de l’extrait lu', () => {
    const facts = projectFacts('p', [], {
      projectId: 'p', total: 10, completed: 4, overdue: 2, inReview: 0, nextDeadline: '2027-01-05',
    }, NOW);
    expect(facts).toMatchObject({ open: 6, overdue: 2, next: { date: '2027-01-05', name: null } });
  });
});

describe('tri par gravité', () => {
  const counts: Record<string, { open: number; overdue: number }> = {
    calme: { open: 3, overdue: 0 },
    retards: { open: 8, overdue: 3 },
    declare: { open: 3, overdue: 0 },
    difficulte: { open: 3, overdue: 0 },
    depasse: { open: 1, overdue: 0 },
    muet: { open: 1, overdue: 0 },
    fini: { open: 0, overdue: 0 },
  };
  const list = [
    project('fini', { status: 'done', health: 'off_track' }),
    project('calme', { health: 'on_track' }),
    project('muet'),
    project('retards'),
    project('depasse', { dueDate: '2026-12-01' }),
    project('declare', { health: 'at_risk' }),
    project('difficulte', { health: 'off_track' }),
  ];

  it('met les projets à risque d’abord, les terminés à la fin', () => {
    const sorted = [...list].sort((a, b) => compareBySeverity(a, b, (p) => counts[p.id], NOW));
    expect(sorted.map((p) => p.id)).toEqual(['difficulte', 'declare', 'depasse', 'retards', 'muet', 'calme', 'fini']);
  });

  it('sert `sortProjects` avec les compteurs du serveur', () => {
    const stats = new Map([
      ['a', { projectId: 'a', total: 3, completed: 0, overdue: 0, inReview: 0, nextDeadline: null }],
      ['b', { projectId: 'b', total: 3, completed: 0, overdue: 2, inReview: 0, nextDeadline: null }],
    ]);
    expect(sortProjects([project('a'), project('b')], 'severity', [], stats).map((p) => p.id)).toEqual(['b', 'a']);
  });
});
