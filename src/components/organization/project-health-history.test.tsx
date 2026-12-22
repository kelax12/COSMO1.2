// @vitest-environment jsdom
// Santé sur l'écran, avec et sans les migrations 273 et 274 : ce qui n'existe
// pas en base ne se montre pas, et rien n'est inventé à la place.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, within, waitFor, fireEvent } from '@testing-library/react';
import {
  renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID, ADMIN_ID,
} from '@/test/org-ui-harness';
import type { OrgMember } from '@/modules/organizations';
import { TEAM_PROJECTS_STORAGE_KEY } from '@/modules/team-projects/constants';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { LocalStorageProjectMessagesRepository } from '@/modules/team-projects/messages.local.repository';
import type { TeamOKR } from '@/modules/team-okrs';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import TeamProjectsTab from './TeamProjectsTab';
import OkrHealthControl from './OkrHealthControl';
import ProjectBulkBar from './ProjectBulkBar';

const portfolio = lazyT('portfolio');
let members: OrgMember[] = [];

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(async () => {
  resetOrgWorld();
  setViewport('desktop');
  members = await demoMembers();
});
afterEach(() => vi.restoreAllMocks());

const openProject = async (name: string) => {
  renderApp(
    <TeamProjectsTab orgId={ORG_ID} members={members} currentUserId={session.userId} canEditDependencies={false} isAdmin={session.userId === ADMIN_ID} />,
    { route: '/entreprise/projects' },
  );
  await screen.findByRole('table', { name: portfolio.t('tableAria') });
  fireEvent.click(screen.getByRole('button', { name: portfolio.t('openProject', { name }) }));
};
const discussionTab = () => screen.findByRole('tab', { name: new RegExp(`^${portfolio.t('attention.tab.discussion')}`) });
const publish = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name: portfolio.t('attention.checkinAction') }));
  // Un seul des deux : le formulaire remplace le bouton, et reçoit le focus.
  expect(screen.queryByRole('button', { name: portfolio.t('attention.checkinAction') })).toBeNull();
  const form = screen.getByRole('form', { name: portfolio.t('attention.checkinAria', { name }) });
  expect(form.contains(document.activeElement)).toBe(true);
  expect(form.textContent).not.toContain('..');
  fireEvent.click(within(form).getByRole('radio', { name: portfolio.t('health.at_risk') }));
  // L'historique répond avant la publication, comme pour une personne.
  await new Promise((r) => setTimeout(r, 50));
  fireEvent.click(within(form).getByRole('button', { name: portfolio.t('attention.publish') }));
  await waitFor(() => expect(storedNote(name).health).toBe('at_risk'));
};
const storedNote = (name: string) =>
  (JSON.parse(localStorage.getItem(TEAM_PROJECTS_STORAGE_KEY) ?? '[]') as { name: string; health?: string; healthNote?: string | null }[])
    .find((p) => p.name === name) ?? { health: undefined, healthNote: undefined };

describe('historique disponible', () => {
  it('le point publié entre dans la frise, sans ligne de faits dans la note', async () => {
    await openProject('Application mobile');
    await publish('Application mobile');
    const frise = await screen.findByRole('list', { name: portfolio.t('lotSante.history') });
    expect(within(frise).getByText(portfolio.t('health.at_risk'))).toBeTruthy();
    expect(storedNote('Application mobile').healthNote).toBeNull();
  });

  it('une semaine sans point se dit en toutes lettres', async () => {
    await openProject('Campagne d’acquisition');
    const frise = await screen.findByRole('list', { name: portfolio.t('lotSante.history') });
    expect(within(frise).getAllByText(portfolio.t('lotSante.noPoint')).length).toBeGreaterThan(0);
  });

  it('les non-lus se lisent sur l onglet, et disparaissent une fois la discussion ouverte', async () => {
    await openProject('Refonte du site');
    const label = portfolio.tp('lotSante.unread', 2);
    expect(await screen.findByText(label)).toBeTruthy();
    fireEvent.click(await discussionTab());
    await waitFor(() => expect(screen.queryByText(label)).toBeNull());
  });
});

describe('portefeuille', () => {
  it('la démo montre des santés variées, un projet sans point, et aucune commande en plus sur une ligne', async () => {
    renderApp(
      <TeamProjectsTab orgId={ORG_ID} members={members} currentUserId={session.userId} canEditDependencies={false} isAdmin />,
      { route: '/entreprise/projects' },
    );
    const table = within(await screen.findByRole('table', { name: portfolio.t('tableAria') }));
    for (const key of ['health.on_track', 'health.at_risk', 'health.off_track', 'attention.undeclared', 'lotSante.checkinDue'] as const) {
      expect(table.getAllByText(portfolio.t(key)).length).toBeGreaterThan(0);
    }
    expect(table.queryByRole('button', { name: portfolio.t('attention.checkinAction') })).toBeNull();
  });
});

describe('santé en masse', () => {
  it('la note du point précédent ne passe pas sous le nom de qui change la santé', async () => {
    const project = (await new LocalStorageTeamProjectsRepository().getProjects(ORG_ID)).find((p) => p.name === 'Refonte du site');
    if (!project) throw new Error('projet de démo absent');
    expect(project.healthNote).toBeTruthy();
    renderApp(<ProjectBulkBar selected={[project]} members={members} canEdit canArchive={false} onDone={() => {}} onExit={() => {}} />);
    fireEvent.keyDown(screen.getByRole('button', { name: portfolio.t('attention.health') }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: portfolio.t('health.on_track') }));
    await waitFor(() => expect(storedNote('Refonte du site')).toMatchObject({ health: 'on_track', healthNote: null }));
  });
});

describe('migration 274 non appliquée', () => {
  beforeEach(() => {
    vi.spyOn(LocalStorageTeamProjectsRepository.prototype, 'getProjectHealthPoints').mockResolvedValue(null as never);
    vi.spyOn(LocalStorageProjectMessagesRepository.prototype, 'getUnreadCount').mockResolvedValue(null as never);
  });

  it('ni frise ni repère, aucune écriture de lecture, et la note garde ses faits datés', async () => {
    const markRead = vi.spyOn(LocalStorageProjectMessagesRepository.prototype, 'markRead');
    await openProject('Application mobile');
    await publish('Application mobile');
    expect(screen.queryByText(portfolio.t('lotSante.history'))).toBeNull();
    expect(storedNote('Application mobile').healthNote).toBeTruthy();
    const tab = await discussionTab();
    expect(tab.textContent).toBe(portfolio.t('attention.tab.discussion'));
    fireEvent.click(tab);
    await screen.findByText(portfolio.t('chat.title'));
    expect(markRead).not.toHaveBeenCalled();
  });
});

describe('santé d un objectif', () => {
  const okr: TeamOKR = { id: 'tokr-2', orgId: ORG_ID, title: 'Cap', createdBy: 'u', createdAt: '', teamIds: [], keyResults: [] };

  it('mig. 273 non appliquée : rien, pas même « non déclarée »', () => {
    const { container } = renderApp(<OkrHealthControl okr={okr} canEdit />);
    expect(container.textContent).toBe('');
  });

  it('se lit au repos, se déplie au clic, et ne se modifie pas sans le droit', () => {
    const { unmount } = renderApp(<OkrHealthControl okr={{ ...okr, health: null }} canEdit />);
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    unmount();
    renderApp(<OkrHealthControl okr={{ ...okr, health: 'at_risk' }} canEdit={false} />);
    expect(screen.getByText(portfolio.t('health.at_risk'))).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
