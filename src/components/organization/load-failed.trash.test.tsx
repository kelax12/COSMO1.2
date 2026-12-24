// @vitest-environment jsdom
// Une lecture en échec ne se lit jamais comme une absence (« aucun projet », « créez votre première équipe »).
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import type { ReactElement } from 'react';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID, ADMIN_ID } from '@/test/org-ui-harness';
import type { OrgMember } from '@/modules/organizations';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import TeamTrashDialog from './TeamTrashDialog';
import AutomationsEditor from './config/AutomationsEditor';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { LocalStorageOrgConfigRepository } from '@/modules/org-config/local.repository';

// Les dépôts de la fabrique sont des mandataires paresseux : on espionne les classes.
const projects = LocalStorageTeamProjectsRepository.prototype;
const config = LocalStorageOrgConfigRepository.prototype;
const ta = lazyT('orgAdmin');
let members: OrgMember[] = [];
const common = () => ({ orgId: ORG_ID, members, currentUserId: ADMIN_ID, isAdmin: true });

/** Fait échouer la première lecture ; la suivante rend la vraie réponse. */
const failOnce = <T extends object>(repo: T, method: keyof T & string) =>
  vi.spyOn(repo as unknown as Record<string, () => Promise<unknown>>, method).mockRejectedValueOnce(new Error('réseau'));

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(async () => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
  resetOrgWorld();
  setViewport('desktop');
  members = await demoMembers();
});
afterEach(() => vi.restoreAllMocks());

const expectFailureThenRetry = async (ui: ReactElement, message: string, route: string) => {
  renderApp(ui, { route });
  const alert = await screen.findByText(new RegExp(message));
  fireEvent.click(alert.querySelector('button') as HTMLButtonElement);
  await waitFor(() => expect(screen.queryByText(new RegExp(message))).toBeNull());
};

describe('corbeille et règles, lecture en échec', () => {
  it('Corbeille', async () => {
    failOnce(projects, 'getTrash');
    await expectFailureThenRetry(<TeamTrashDialog orgId={ORG_ID} projects={[]} members={members} />, ta.t('loadErrors.trash'), '/entreprise/projects');
  });

  it('Règles automatiques', async () => {
    failOnce(config, 'getAutomations');
    await expectFailureThenRetry(<AutomationsEditor orgId={ORG_ID} members={members} projects={[]} canEdit />, ta.t('loadErrors.automations'), '/entreprise/settings');
  });
});
