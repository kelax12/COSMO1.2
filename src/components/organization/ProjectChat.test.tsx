// @vitest-environment jsdom
// Conversation d'un projet : une lecture en échec n'est pas une conversation vide.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID } from '@/test/org-ui-harness';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { LocalStorageProjectMessagesRepository } from '@/modules/team-projects/messages.local.repository';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import ProjectChat from './ProjectChat';

const pf = lazyT('portfolio');

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(() => { resetOrgWorld(); setViewport('desktop'); });
afterEach(() => { vi.restoreAllMocks(); });

describe('ProjectChat', () => {
  it('dit que les messages ne se chargent pas, et réessaie', async () => {
    const [project] = await new LocalStorageTeamProjectsRepository().getProjects(ORG_ID);
    const read = vi.spyOn(LocalStorageProjectMessagesRepository.prototype, 'getProjectMessages').mockRejectedValue(new Error('réseau'));
    renderApp(<ProjectChat project={project} projectMembers={[]} members={await demoMembers()} currentUserId={session.userId} readOnly={false} />);
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 });
    expect(screen.queryByText(pf.t('chat.empty'))).toBeNull();
    read.mockRestore();
    fireEvent.click(alert.querySelector('button')!);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
