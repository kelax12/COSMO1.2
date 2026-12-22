// @vitest-environment jsdom
// Le validateur sans autre droit : « Valider » dans « À décider » et dans la
// fiche quand la base sait le faire (mig. 282), « Voir la fiche » sinon.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import {
  renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID,
} from '@/test/org-ui-harness';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import type { OrgMember } from '@/modules/organizations';
import type { TeamTask } from '@/modules/team-projects';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({
    ...fakeAuth(),
    user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` },
  }),
}));
// Aucun droit d'écriture ordinaire : c'est tout le sujet.
vi.mock('./apercu-decisions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./apercu-decisions')>()),
  canDecideReview: () => false,
}));

import ApercuDecisions from './ApercuDecisions';
import TeamTaskReviewActions from './TeamTaskReviewActions';
import { resetSettledDecisions } from './apercu-decisions.hooks';

const t = lazyT('orgAdmin');
const proto = LocalStorageTeamProjectsRepository.prototype;
const repo = new LocalStorageTeamProjectsRepository();
let members: OrgMember[] = [];
let task: TeamTask;

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(async () => {
  resetOrgWorld();
  resetSettledDecisions();
  setViewport('desktop');
  members = await demoMembers();
  [task] = await repo.getTasks(ORG_ID, { validatorId: session.userId, status: 'review' });
});
afterEach(() => { vi.restoreAllMocks(); });

const approve = () => t.t('decisions.aria.approve', { name: task.name });
const renderBlock = () =>
  renderApp(<ApercuDecisions orgId={ORG_ID} currentUserId={session.userId} members={members} onOpenTask={() => {}} />, { route: '/entreprise' });
const status = async () => (await repo.getTasks(ORG_ID)).find((x) => x.id === task.id)!.status;

describe('À décider', () => {
  it('valide par la décision du validateur, sans « Annuler » qu il ne pourrait pas écrire', async () => {
    const decide = vi.spyOn(proto, 'decideTaskReview');
    renderBlock();
    fireEvent.click(await screen.findByRole('button', { name: approve() }));
    await screen.findByText(t.t('decisions.done.approved', { name: task.name }));
    expect(decide).toHaveBeenCalledWith(task.id, true);
    expect(await status()).toBe('done');
    expect(screen.queryByRole('button', { name: new RegExp(`^${t.t('decisions.undo')}`) })).toBeNull();
  });

  it('garde « Voir la fiche » tant que la migration manque', async () => {
    const probe = vi.spyOn(proto, 'canDecideAsValidator').mockResolvedValue(false);
    renderBlock();
    await screen.findByRole('button', { name: t.t('s1Raccords.openSheetAria', { name: task.name }) });
    await waitFor(() => expect(probe).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: approve() })).toBeNull();
  });
});

describe('fiche de tâche', () => {
  it('renvoie la tâche puis ferme la fiche', async () => {
    const onDone = vi.fn();
    renderApp(<TeamTaskReviewActions orgId={ORG_ID} task={task} onDone={onDone} />, { route: '/entreprise' });
    fireEvent.click(await screen.findByRole('button', { name: t.t('decisions.aria.reject', { name: task.name }) }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(await status()).toBe('in_progress');
  });

  it('ne montre rien tant que la migration manque', async () => {
    const probe = vi.spyOn(proto, 'canDecideAsValidator').mockResolvedValue(false);
    renderApp(<TeamTaskReviewActions orgId={ORG_ID} task={task} onDone={() => {}} />, { route: '/entreprise' });
    await waitFor(() => expect(probe).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: approve() })).toBeNull();
  });
});
