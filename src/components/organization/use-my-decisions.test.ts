// La pastille d'Aperçu : même calcul que « En attente de moi », et elle ne
// baisse que quand l'élément est traité.
import { describe, expect, it } from 'vitest';
import type { TeamTask } from '@/modules/team-projects';
import type { OrgNotification } from '@/modules/organizations';
import { countDecisions, type DecisionSources } from './use-my-decisions';

const task = (over: Partial<TeamTask>): TeamTask => ({
  id: 't', orgId: 'o', projectId: 'p', name: 'T', priority: 3, completed: false, status: 'todo',
  assigneeIds: ['me'], createdBy: 'boss', createdAt: '2026-09-01', updatedAt: '2026-09-01', ...over,
});
const mention = (taskId: string, readAt: string | null = null): OrgNotification => ({
  id: `m-${taskId}`, orgId: 'o', actorId: 'x', kind: 'mention', taskId, readAt, createdAt: '2026-09-02',
});
const sources = (over: Partial<DecisionSources>): DecisionSources => ({
  me: 'me', open: [], deps: [], toValidate: [], notifications: [], known: new Map(), ...over,
});
const known = (...tasks: TeamTask[]) => new Map(tasks.map((t) => [t.id, t]));

describe('countDecisions', () => {
  it('rien à décider : 0', () => {
    expect(countDecisions(sources({}))).toBe(0);
  });

  it('additionne validations, mentions et tâches qui en bloquent d autres', () => {
    const mine = task({ id: 'mine' });
    const waiting = task({ id: 'waiting', assigneeIds: ['autre'] });
    const cited = task({ id: 'cited', assigneeIds: ['autre'] });
    expect(countDecisions(sources({
      open: [mine],
      deps: [{ taskId: 'waiting', dependsOnId: 'mine' } as DecisionSources['deps'][number]],
      toValidate: [task({ id: 'rev', status: 'review', validatorId: 'me' })],
      notifications: [mention('cited')],
      known: known(mine, waiting, cited),
    }))).toBe(3);
  });

  it('baisse quand l élément est traité : revue validée, mention lue', () => {
    const cited = task({ id: 'cited' });
    expect(countDecisions(sources({ toValidate: [task({ status: 'done', validatorId: 'me' })] }))).toBe(0);
    expect(countDecisions(sources({ notifications: [mention('cited', '2026-09-03')], known: known(cited) }))).toBe(0);
  });

  it('une mention sur une tâche que je ne lis plus ne compte pas, une autre notification non plus', () => {
    expect(countDecisions(sources({ notifications: [mention('partie')] }))).toBe(0);
    expect(countDecisions(sources({
      notifications: [{ ...mention('t'), kind: 'task_assigned' }], known: known(task({})),
    }))).toBe(0);
  });
});
