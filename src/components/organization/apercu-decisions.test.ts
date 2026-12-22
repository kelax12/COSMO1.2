import { describe, expect, it } from 'vitest';
import type { OrgJoinRequest, OrgNotification } from '@/modules/organizations';
import type { TeamTask } from '@/modules/team-projects';
import { listDecisions, type DecisionSources } from './apercu-decisions';

const NOW = new Date(2026, 11, 22, 12);
const task = (id: string, p: Partial<TeamTask> = {}) =>
  ({ id, name: id, assigneeIds: [], completed: false, deadline: '', status: 'todo', createdAt: '2026-12-10T10:00:00Z', ...p } as TeamTask);
const sources = (p: Partial<DecisionSources> = {}): DecisionSources => ({
  me: 'me', myOpen: [], toValidate: [], deps: [], known: [], notifications: [], joinRequests: [], ...p,
});
const blocks = (mine: TeamTask, other: TeamTask): Partial<DecisionSources> => ({
  myOpen: [mine], deps: [{ taskId: other.id, dependsOnId: mine.id } as never], known: [mine, other],
});

describe('listDecisions', () => {
  it('échéance atteinte d’abord (la plus ancienne), puis blocage, validation, demande, mention', () => {
    const mine = task('mine', { assigneeIds: ['me'] });
    const other = task('other', { assigneeIds: ['a'] });
    const list = listDecisions(sources({
      ...blocks(mine, other),
      toValidate: [
        task('later', { status: 'review', validatorId: 'me', deadline: '2027-01-10' }),
        task('today', { status: 'review', validatorId: 'me', deadline: '2026-12-22' }),
        task('old', { status: 'review', validatorId: 'me', deadline: '2026-12-01' }),
      ],
      joinRequests: [{ id: 'j1', requestedAt: '2026-12-20T00:00:00Z' } as OrgJoinRequest],
      notifications: [{ id: 'n1', kind: 'mention', readAt: null, taskId: 'other', createdAt: '2026-12-01' } as OrgNotification],
    }), NOW);
    expect(list.map((d) => d.key)).toEqual([
      'review:old', 'review:today', 'blocking:mine', 'review:later', 'join:j1', 'mention:n1',
    ]);
  });

  it('ma tâche déjà en validation n’attend plus rien de moi', () => {
    const mine = task('mine', { assigneeIds: ['me'], status: 'review' });
    expect(listDecisions(sources(blocks(mine, task('x', { assigneeIds: ['a'] }))), NOW)).toEqual([]);
  });

  it('une mention sur une tâche inconnue ou déjà lue ne compte pas', () => {
    const n = (id: string, p: Partial<OrgNotification>) => ({ id, kind: 'mention', readAt: null, taskId: 'x', createdAt: '2026-12-01', ...p } as OrgNotification);
    expect(listDecisions(sources({ notifications: [n('a', {})] }), NOW)).toEqual([]);
    expect(listDecisions(sources({ known: [task('x')], notifications: [n('b', { readAt: '2026-12-02' })] }), NOW)).toEqual([]);
  });
});
