// @vitest-environment jsdom
// En-tête desktop de l'espace entreprise (piste B, 2026-12-15) : la section en
// titre, l'organisation en fil d'Ariane. Garde les deux promesses qu'on ne
// voit pas d'un coup d'œil :
//   • le titre garde l'organisation dans son nom accessible (les e2e et les
//     lecteurs d'écran le cherchent par `heading /nova studio/`) ;
//   • le nom est toujours un sélecteur (même seul, il propose « Créer ou rejoindre »).
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ensureNamespaces } from '@/i18n/catalog';

const nova = { id: 'o1', name: 'Nova Studio', avatarUrl: null, myRole: 'admin' };
const atelier = { id: 'o2', name: 'Atelier Nord', avatarUrl: null, myRole: 'member' };
let organizations = [nova];

vi.mock('@/modules/organizations', () => ({
  useActiveOrganization: () => ({
    activeOrg: nova, organizations, setActiveOrgId: vi.fn(), isLoading: false, wasOrgMember: true,
  }),
}));

const { default: OrgPageHeader } = await import('./OrgPageHeader');

const renderHeader = () =>
  render(<MemoryRouter><OrgPageHeader title="Projets" meta="15 membres" /></MemoryRouter>);

describe('OrgPageHeader', () => {
  beforeAll(async () => {
    await ensureNamespaces(['org'], 'fr');
  });

  beforeEach(() => {
    organizations = [nova];
  });

  it('titre = section, nom accessible avec l’organisation', () => {
    renderHeader();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Projets, Nova Studio');
    expect(screen.getByRole('heading', { name: /nova studio/i })).toBeTruthy();
  });

  it('une seule organisation : le sélecteur est là quand même', async () => {
    renderHeader();
    expect(await screen.findByRole('button', { name: "Nova Studio, changer d'entreprise" }, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText('NS')).toBeTruthy();
  });

  it('plusieurs organisations : le sélecteur reste là', async () => {
    organizations = [nova, atelier];
    renderHeader();
    expect(await screen.findByRole('button', { name: "Nova Studio, changer d'entreprise" }, { timeout: 5000 })).toBeTruthy();
  });
});
