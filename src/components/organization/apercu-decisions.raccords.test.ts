import { describe, it, expect } from 'vitest';
import type { TeamTask } from '@/modules/team-projects';
import { canDecideReview, listDecisions, type DecisionSources } from './apercu-decisions';

const review: TeamTask = {
  id: 't1', orgId: 'o1', projectId: 'p1', name: 'Tache', priority: 3, assigneeIds: ['other'],
  createdBy: 'other', validatorId: 'me', completed: false, status: 'review',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
};
const ctx = { me: 'me', isAdmin: false, editAny: false };
const sources: DecisionSources = {
  me: 'me', myOpen: [], toValidate: [], deps: [], known: [], notifications: [], joinRequests: [],
};

describe('canDecideReview', () => {
  it('refuse au validateur sans autre droit', () => {
    expect(canDecideReview(review, ctx)).toBe(false);
  });

  it('accepte avec un droit que la base reconnaît', () => {
    expect(canDecideReview(review, { ...ctx, editAny: true })).toBe(true);
    expect(canDecideReview(review, { ...ctx, projectRole: 'contributor' })).toBe(true);
    expect(canDecideReview({ ...review, assigneeIds: ['me'] }, ctx)).toBe(true);
    expect(canDecideReview({ ...review, createdBy: 'me' }, ctx)).toBe(true);
    expect(canDecideReview(review, { ...ctx, isAdmin: true })).toBe(true);
  });

  it('refuse au lecteur du projet non assigné, même avec task.editAny', () => {
    expect(canDecideReview(review, { ...ctx, editAny: true, projectRole: 'viewer' })).toBe(false);
  });
});

describe('listDecisions', () => {
  it('garde la ligne à valider sans action quand la base refuserait', () => {
    const [d] = listDecisions({ ...sources, toValidate: [review], canReview: () => false });
    expect(d).toMatchObject({ kind: 'review', actionable: false });
  });

  it('laisse décider le validateur à ce seul titre quand la base le permet', () => {
    const at = (canReview: boolean) =>
      listDecisions({ ...sources, toValidate: [review], canReview: () => canReview, validatorRight: true })[0];
    expect(at(false)).toMatchObject({ actionable: true, asValidator: true });
    expect(at(true)).toMatchObject({ actionable: true, asValidator: false });
  });

  it('compte une ligne par demande de relais, et plus rien une fois traitée', () => {
    const absence = { id: 'a1', orgId: 'o1', userId: 'u2', startDay: '2026-12-28', endDay: '2026-12-31', coverRequestedAt: '2026-12-20T10:00:00Z' };
    expect(listDecisions({ ...sources, coverRequests: [absence] }).map((d) => d.key)).toEqual(['absence:a1']);
    expect(listDecisions({ ...sources, coverRequests: [] })).toHaveLength(0);
  });
});
