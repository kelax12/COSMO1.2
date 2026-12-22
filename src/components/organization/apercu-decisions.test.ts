import { describe, expect, it } from 'vitest';
import type { OrgJoinRequest, OrgNotification } from '@/modules/organizations';
import type { OrgAbsence } from '@/modules/org-absences';
import type { TeamTask } from '@/modules/team-projects';
import { listDecisions, type DecisionSources } from './apercu-decisions';

const NOW = new Date(2026, 11, 22, 12);
const task = (id: string, p: Partial<TeamTask> = {}) =>
  ({ id, name: id, assigneeIds: [], completed: false, deadline: '', status: 'todo', createdAt: '2026-12-10T10:00:00Z', ...p } as TeamTask);
const sources = (p: Partial<DecisionSources> = {}): DecisionSources => ({
  me: 'me', toValidate: [], known: [], notifications: [], joinRequests: [], ...p,
});

describe('listDecisions', () => {
  it('échéance atteinte d’abord (la plus ancienne), puis validation, relais, demande, mention', () => {
    const list = listDecisions(sources({
      known: [task('other', { assigneeIds: ['a'] })],
      coverRequests: [{ id: 'a1', startDay: '2026-12-28', endDay: '2026-12-31', coverRequestedAt: '2026-12-20T10:00:00Z' } as OrgAbsence],
      toValidate: [
        task('later', { status: 'review', validatorId: 'me', deadline: '2027-01-10' }),
        task('today', { status: 'review', validatorId: 'me', deadline: '2026-12-22' }),
        task('old', { status: 'review', validatorId: 'me', deadline: '2026-12-01' }),
      ],
      joinRequests: [{ id: 'j1', requestedAt: '2026-12-20T00:00:00Z' } as OrgJoinRequest],
      notifications: [{ id: 'n1', kind: 'mention', readAt: null, taskId: 'other', createdAt: '2026-12-01' } as OrgNotification],
    }), NOW);
    expect(list.map((d) => d.key)).toEqual([
      'review:old', 'review:today', 'review:later', 'absence:a1', 'join:j1', 'mention:n1',
    ]);
  });

  it('une tâche à moi, en retard et connue, n’est pas une décision', () => {
    const mine = task('mine', { assigneeIds: ['me'], deadline: '2026-12-01' });
    expect(listDecisions(sources({ known: [mine, task('x', { assigneeIds: ['a'] })] }), NOW)).toEqual([]);
  });

  it('une mention sur une tâche inconnue ou déjà lue ne compte pas', () => {
    const n = (id: string, p: Partial<OrgNotification>) => ({ id, kind: 'mention', readAt: null, taskId: 'x', createdAt: '2026-12-01', ...p } as OrgNotification);
    expect(listDecisions(sources({ notifications: [n('a', {})] }), NOW)).toEqual([]);
    expect(listDecisions(sources({ known: [task('x')], notifications: [n('b', { readAt: '2026-12-02' })] }), NOW)).toEqual([]);
  });
});
