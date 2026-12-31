// @vitest-environment jsdom
// L'ordre des onglets est une décision d'Axel : Accueil, Tâches, Agenda,
// Habitudes, Objectifs. Entreprise et Statistiques s'ouvrent depuis l'avatar,
// « Créer » depuis l'en-tête. Ce qui attend en entreprise se dit donc sur
// l'avatar : sans lui, une décision en attente serait invisible.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ensureNamespaces } from '@/i18n/catalog';
import { AvatarMenuButton, CreateButton, OPEN_MOBILE_MENU } from '@/components/mobile';

let activeOrg: { id: string } | null = null;

vi.mock('@/modules/organizations', () => ({
  useActiveOrganization: () => ({
    activeOrg, organizations: [], setActiveOrgId: vi.fn(),
  }),
}));
// La barre lit les compteurs VENTILÉS (`members` / `projects`),
// plus le total — le mock suit, sinon le composant lit `undefined.members`.
let orgBadges = { projects: 0, members: 0, total: 0, projectItems: [], memberItems: [] };
vi.mock('@/lib/hooks/use-org-notifications', () => ({
  useOrgBadges: () => orgBadges,
  useOrgNotificationCount: () => orgBadges.total,
}));
// Le signal de l'avatar lit « À décider » (chargée à la demande).
let decisionCount = 0;
vi.mock('@/components/organization/apercu-decisions.hooks', () => ({
  useApercuDecisions: () => ({ items: [], count: decisionCount, isLoading: false }),
}));
vi.mock('@/modules/auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
vi.mock('@/modules/friends', () => ({ usePendingRequestCount: () => 0 }));
vi.mock('@/modules/tasks', () => ({ useTasks: () => ({ data: [] }) }));
// Le menu de l'avatar monte des providers dont ce test n'a pas besoin.
vi.mock('@/components/TaskModal', () => ({ default: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div data-testid="fiche-tache" /> : null) }));
vi.mock('./MobileMoreSheet', () => ({ default: ({ open }: { open: boolean }) => (open ? <div data-testid="menu" /> : null) }));

const { default: MobileTabBar } = await import('./MobileTabBar');

const labels = () => screen.getAllByRole('link').map((a) => a.textContent?.trim() ?? '');

/** La barre et ce que les en-têtes en lisent. */
const renderBar = (at = '/dashboard') => render(
  <MemoryRouter initialEntries={[at]}><AvatarMenuButton /><CreateButton /><MobileTabBar /></MemoryRouter>,
);

const reset = () => {
  activeOrg = null;
  decisionCount = 0;
  orgBadges = { projects: 0, members: 0, total: 0, projectItems: [], memberItems: [] };
};

describe('MobileTabBar, les onglets', () => {
  beforeAll(async () => { await ensureNamespaces(['common'], 'fr'); });
  beforeEach(reset);

  it('cinq onglets, dans l’ordre d’Axel', () => {
    renderBar();
    expect(labels()).toEqual(['Accueil', 'Tâches', 'Agenda', 'Habitudes', 'Objectifs']);
  });

  it('les mêmes pour un membre d’une organisation', () => {
    activeOrg = { id: 'org-1' };
    renderBar();
    expect(labels()).toEqual(['Accueil', 'Tâches', 'Agenda', 'Habitudes', 'Objectifs']);
  });

  it('« Créer », en tête de page, propose les quatre créations ; une tâche se saisit sur place', async () => {
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Créer' }));
    const sheet = await screen.findByRole('dialog');
    const names = within(sheet).getAllByRole('button').map((b) => b.textContent).filter(Boolean);
    expect(names).toEqual(['Tâche', 'Événement', 'Habitude', 'Objectif']);

    fireEvent.click(within(sheet).getByRole('button', { name: 'Tâche' }));
    expect(await screen.findByTestId('fiche-tache')).toBeTruthy();
  });

  it('🔴 l’évènement de l’avatar ouvre le menu : seul accès mobile à Entreprise, Statistiques et Paramètres', () => {
    renderBar();
    expect(screen.queryByTestId('menu')).toBeNull();
    act(() => { window.dispatchEvent(new CustomEvent(OPEN_MOBILE_MENU)); });
    expect(screen.getByTestId('menu')).toBeTruthy();
  });
});

// Deux niveaux de signal, jamais ensemble : un nombre pour ce qui attend une
// réponse, un point pour ce qui est seulement nouveau.
describe('L’avatar dit ce qui attend en entreprise', () => {
  beforeAll(async () => { await ensureNamespaces(['common'], 'fr'); });
  beforeEach(() => { reset(); activeOrg = { id: 'org-1' }; });

  it('des décisions en attente : le nombre de « À décider »', async () => {
    decisionCount = 8;
    orgBadges = { ...orgBadges, members: 1, total: 1 };
    renderBar();
    expect(await screen.findByRole('button', { name: /8 décisions vous attendent/i })).toBeTruthy();
  });

  it('seulement du nouveau : un point, et aucun chiffre', async () => {
    orgBadges = { ...orgBadges, projects: 4, total: 4 };
    renderBar();
    const avatar = await screen.findByRole('button', { name: /nouveautés/i });
    expect(avatar.textContent).not.toMatch(/\d/);
  });

  it('les deux à la fois : la décision gagne', async () => {
    decisionCount = 2;
    orgBadges = { ...orgBadges, projects: 9, total: 9 };
    renderBar();
    expect(await screen.findByRole('button', { name: /2 décisions/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /nouveautés/i })).toBeNull();
  });

  it('rien en attente, ou plus d’organisation : aucune marque', () => {
    activeOrg = null;
    decisionCount = 3;
    renderBar();
    expect(screen.queryByRole('button', { name: /décision|nouveautés/i })).toBeNull();
  });
});
