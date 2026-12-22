// TEAM-PROJECTS · Décision du validateur en démo : miroir des refus de
// `decide_team_task_review` (mig. 282), dans le même ordre.
import { makeApiError } from '@/lib/normalizeApiError';
import { DEMO_USER_ID } from './constants';
import type { TeamTask, UpdateTeamTaskInput } from './types';

/** Ce que la décision écrit : un statut, rien d'autre. Lève le refus de la base. */
export function reviewDecisionPatch(task: TeamTask | undefined, accept: boolean): Pick<UpdateTeamTaskInput, 'status'> {
  if (!task) throw makeApiError('not_found');
  if (task.validatorId !== DEMO_USER_ID) throw makeApiError('forbidden');
  if (task.status !== 'review' || task.completed) throw makeApiError('review_not_pending');
  return { status: accept ? 'done' : 'in_progress' };
}
