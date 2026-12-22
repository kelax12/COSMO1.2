// @vitest-environment jsdom
// En-tête desktop de l'espace entreprise : la section en titre, la recherche,
// les actions. Le titre garde l'organisation dans son nom accessible (les e2e et
// les lecteurs d'écran le cherchent par `heading /nova studio/`). Le sélecteur
// d'organisation vit dans la barre : `OrgSidebar.test.tsx`.
import { beforeAll, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ensureNamespaces } from '@/i18n/catalog';
import OrgPageHeader from './OrgPageHeader';

beforeAll(async () => { await ensureNamespaces(['orgAdmin'], 'fr'); });

it('titre = section, nom accessible avec l’organisation, recherche et actions', () => {
  const onSearch = vi.fn();
  render(<OrgPageHeader title="Projets" orgName="Nova Studio" onSearch={onSearch} actions={<button>Créer</button>} />);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Projets, Nova Studio');
  fireEvent.click(screen.getByRole('button', { name: /rechercher/i }));
  expect(onSearch).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Créer' })).toBeTruthy();
});
