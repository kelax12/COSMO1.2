// @vitest-environment jsdom
// « Assigner un projet » change qui lit le projet : on ne propose que les
// projets que la base laissera modifier, et on confirme avant d'écrire.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID, ADMIN_ID } from '@/test/org-ui-harness';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import TeamsSection from './TeamsSection';

const org = lazyT('org');
beforeAll(async () => { await warmDemoCaches(); });
beforeEach(() => { resetOrgWorld(); setViewport('desktop'); });
afterEach(() => vi.restoreAllMocks());

describe('assigner un projet existant à une équipe', () => {
  it('demande confirmation avant de changer l’audience', async () => {
    const update = vi.spyOn(LocalStorageTeamProjectsRepository.prototype, 'updateProject');
    const members = await demoMembers();
    renderApp(<TeamsSection orgId={ORG_ID} members={members} currentUserId={ADMIN_ID} isAdmin canCreateTeam />, { route: '/entreprise/teams' });
    const more = await waitFor(() => {
      const found = document.querySelector('button[aria-haspopup="menu"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    fireEvent.pointerDown(more, { button: 0, ctrlKey: false });
    fireEvent.keyDown(await screen.findByRole('menuitem', { name: org.t('team.menu.assignProject') }), { key: 'ArrowRight' });
    fireEvent.keyDown(await screen.findByRole('menuitem', { name: org.t('team.menu.existingProject') }), { key: 'ArrowRight' });
    const search = await screen.findByRole('searchbox', { name: org.t('team.menu.searchProject') });
    const pick = search.closest('[role="menu"]')!.querySelector('[role="menuitem"]') as HTMLElement;
    fireEvent.click(pick);
    const confirm = await screen.findByRole('button', { name: org.t('project.audienceDialog.confirm') });
    expect(update).not.toHaveBeenCalled();
    fireEvent.click(confirm);
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  });
});
