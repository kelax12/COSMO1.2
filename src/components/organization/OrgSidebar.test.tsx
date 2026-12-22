// @vitest-environment jsdom
// La seule barre de l'espace entreprise, montée sur la démo réelle : ordre des
// entrées, vue Personnes sous Équipes, pastille unique, repli mémorisé, et tout
// ce qui doit rester atteignable (organisation, thème, compte, perso, aide).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ensureNamespaces } from '@/i18n/catalog';

const nova = { id: 'o1', name: 'Nova Studio', avatarUrl: null, myRole: 'admin', ownerId: 'me' };
const state = vi.hoisted(() => ({
  access: { isAdmin: true, isOwner: true, overQuota: false, reportsKnown: true, canReports: true },
  decisions: 3,
  pins: { pinned: [] as unknown[], recent: [{ id: 'r', label: 'Récent', dotClass: '', href: '/x' }], pinnable: undefined, toggle: vi.fn() },
}));
vi.mock('@/modules/organizations', () => ({
  useActiveOrganization: () => ({ activeOrg: nova, organizations: [nova], setActiveOrgId: vi.fn() }),
}));
vi.mock('@/modules/auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me', name: 'Moi' }, isDemo: true }) }));
vi.mock('./use-org-access', () => ({ useOrgAccess: () => state.access }));
vi.mock('./apercu-decisions.hooks', () => ({ useApercuDecisions: () => ({ items: [], count: state.decisions, isLoading: false }) }));
vi.mock('./org-page.hooks', () => ({ useProjectShortcuts: () => state.pins }));
vi.mock('@/components/layout/AccountMenu', () => ({
  default: ({ help }: { help: { label: string; onSelect: () => void }[] }) => (
    <div>{help.map((h) => <button key={h.label} onClick={h.onSelect}>{h.label}</button>)}</div>
  ),
}));
vi.mock('@/components/SyncStatusIndicator', () => ({ default: () => null }));
vi.mock('@/components/ThemeToggle', () => ({ default: () => <button>theme</button> }));

const { default: OrgSidebar } = await import('./OrgSidebar');
const renderAt = (path: string) => render(<MemoryRouter initialEntries={[path]}><OrgSidebar /></MemoryRouter>);
const nav = () => within(screen.getByRole('navigation', { name: /sections de l.entreprise/i }));

beforeAll(async () => { await ensureNamespaces(['org', 'orgAdmin'], 'fr'); });
beforeEach(() => {
  localStorage.clear();
  state.decisions = 3;
  state.access = { isAdmin: true, isOwner: true, overQuota: false, reportsKnown: true, canReports: true };
  state.pins = { ...state.pins, pinned: [] };
});
afterEach(cleanup);

describe('OrgSidebar', () => {
  it('sept entrées dans l ordre, une seule pastille, sur Aperçu', () => {
    renderAt('/entreprise');
    const links = nav().getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/entreprise', '/entreprise/tasks', '/entreprise/projects', '/entreprise/okr',
      '/entreprise/teams', '/entreprise/reports', '/entreprise/settings',
    ]);
    expect(document.querySelectorAll('[data-org-decisions]')).toHaveLength(1);
    expect(nav().getByRole('link', { name: /^Aperçu.*3 éléments attendent votre décision/ })).toBeTruthy();
  });

  it('rien à décider : aucune pastille', () => {
    state.decisions = 0;
    renderAt('/entreprise');
    expect(document.querySelector('[data-org-decisions]')).toBeNull();
  });

  it.each(['/entreprise/teams', '/entreprise/teams/t1', '/entreprise/members'])('%s allume Équipes', (path) => {
    renderAt(path);
    expect(nav().getByRole('link', { current: 'page' }).textContent).toBe('Équipes');
  });

  it('Rapports suit le droit, et n apparaît pas tant qu il est inconnu', () => {
    state.access = { ...state.access, canReports: false };
    renderAt('/entreprise');
    expect(nav().queryByRole('link', { name: 'Rapports' })).toBeNull();
    cleanup();
    state.access = { ...state.access, canReports: true, reportsKnown: false };
    renderAt('/entreprise');
    expect(nav().queryByRole('link', { name: 'Rapports' })).toBeNull();
  });

  it('repliée : noms gardés, choix mémorisé, « [ » la rouvre', () => {
    renderAt('/entreprise');
    fireEvent.click(screen.getByRole('button', { name: 'Replier la navigation' }));
    cleanup();
    renderAt('/entreprise');
    const bar = document.querySelector('[data-org-sidebar]')!;
    expect(bar.getAttribute('data-folded')).toBe('true');
    expect(nav().getByRole('link', { name: 'Projets' })).toBeTruthy();
    fireEvent.keyDown(window, { key: '[' });
    expect(bar.getAttribute('data-folded')).toBe('false');
  });

  it('les épinglés sont là, pas les récents', () => {
    state.pins = { ...state.pins, pinned: [{ id: 'p', label: 'Refonte', dotClass: '', href: '/entreprise/projects?project=p' }] };
    renderAt('/entreprise');
    expect(nav().getByRole('link', { name: 'Refonte' })).toBeTruthy();
    expect(nav().queryByText('Récent')).toBeNull();
    fireEvent.click(nav().getByRole('button', { name: 'Désépingler Refonte' }));
    expect(state.pins.toggle).toHaveBeenCalledWith('p');
  });

  it('organisation, espace perso, thème, bug, guide et raccourcis restent atteignables', () => {
    const events: string[] = [];
    const note = (e: Event) => events.push(e.type);
    const names = ['open-bug-report', 'open-org-guide', 'open-shortcuts-help'];
    names.forEach((n) => window.addEventListener(n, note));
    renderAt('/entreprise');
    expect(screen.getByRole('button', { name: "Nova Studio, changer d'entreprise" })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Mon espace perso' }).getAttribute('href')).toBe('/dashboard');
    expect(screen.getByRole('button', { name: 'theme' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /bug/i }));
    fireEvent.click(screen.getByRole('button', { name: "Guide de l'entreprise" }));
    fireEvent.click(screen.getByRole('button', { name: 'Raccourcis clavier' }));
    names.forEach((n) => window.removeEventListener(n, note));
    expect(events).toEqual(names);
  });

  it('espace en pause : Équipes mène à Personnes, seul écran qui permet d en sortir', () => {
    state.access = { ...state.access, overQuota: true };
    renderAt('/entreprise/members');
    expect(nav().getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/entreprise/members', '/entreprise/reports', '/entreprise/settings',
    ]);
  });
});
