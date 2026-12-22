// @vitest-environment jsdom
// Santé et non-lus sur l'écran, avec et sans les migrations 273 et 274 : ce qui
// n'existe pas en base ne se montre pas, et rien n'est inventé à la place.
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
  fireEvent.click(within(form).getByRole('button', { name: portfolio.t('attention.publish') }));
  await waitFor(() => expect(storedNote(name).health).toBe('at_risk'));
};
const storedNote = (name: string) =>
  (JSON.parse(localStorage.getItem(TEAM_PROJECTS_STORAGE_KEY) ?? '[]') as { name: string; health?: string; healthNote?: string | null }[])
    .find((p) => p.name === name) ?? { health: undefined, healthNote: undefined };

describe('fiche projet', () => {
  it('la santé actuelle se modifie sur place, sa description préremplie, sans historique', async () => {
    await openProject('Refonte du site');
    const block = within(await screen.findByRole('region', { name: portfolio.t('health.title') }));
    const note = storedNote('Refonte du site').healthNote ?? (await new LocalStorageTeamProjectsRepository().getProjects(ORG_ID))[0].healthNote as string;
    expect(block.getByText(portfolio.t('health.at_risk'))).toBeTruthy();
    expect(block.getByText(note)).toBeTruthy();
    expect(block.queryByRole('list')).toBeNull();
    fireEvent.click(block.getByRole('button'));
    expect((block.getByRole('textbox') as HTMLTextAreaElement).value).toBe(note);
    fireEvent.click(block.getByRole('radio', { name: portfolio.t('health.on_track') }));
    fireEvent.change(block.getByRole('textbox'), { target: { value: 'Rattrapé.' } });
    fireEvent.click(block.getByRole('button', { name: portfolio.t('attention.publish') }));
    await waitFor(() => expect(storedNote('Refonte du site')).toMatchObject({ health: 'on_track', healthNote: 'Rattrapé.' }));
    expect(await block.findByText('Rattrapé.')).toBeTruthy();
  });

  it('sans santé déclarée, la note reste vide : aucun fait n y est ajouté', async () => {
    await openProject('Application mobile');
    await publish('Application mobile');
    expect(storedNote('Application mobile').healthNote).toBeNull();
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
  it('la démo montre des santés variées, un projet sans santé, et aucune commande en plus sur une ligne', async () => {
    renderApp(
      <TeamProjectsTab orgId={ORG_ID} members={members} currentUserId={session.userId} canEditDependencies={false} isAdmin />,
      { route: '/entreprise/projects' },
    );
    const table = within(await screen.findByRole('table', { name: portfolio.t('tableAria') }));
    for (const key of ['health.on_track', 'health.at_risk', 'health.off_track', 'attention.undeclared'] as const) {
      expect(table.getAllByText(portfolio.t(key)).length).toBeGreaterThan(0);
    }
    expect(table.queryByRole('button', { name: portfolio.t('attention.checkinAction') })).toBeNull();
    // Sous le nom, les équipes seulement : ni statut, ni bloqueur, ni point.
    const row = within(table.getByRole('rowheader', { name: /Lancement produit/ }));
    expect(row.getByRole('button').parentElement?.textContent).toBe('Lancement produitDesign');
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
    vi.spyOn(LocalStorageProjectMessagesRepository.prototype, 'getUnreadCount').mockResolvedValue(null as never);
  });

  it('pas de repère de non-lus, aucune écriture de lecture', async () => {
    const markRead = vi.spyOn(LocalStorageProjectMessagesRepository.prototype, 'markRead');
    await openProject('Application mobile');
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
