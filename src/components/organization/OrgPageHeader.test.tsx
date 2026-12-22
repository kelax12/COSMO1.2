// @vitest-environment jsdom
// En-tête desktop de l'espace entreprise : la section en titre et les actions,
// sans barre de recherche. Le titre garde l'organisation dans son nom accessible
// (les e2e et les lecteurs d'écran le cherchent par `heading /nova studio/`). Le
// sélecteur d'organisation vit dans la barre : `OrgSidebar.test.tsx`.
import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import OrgPageHeader from './OrgPageHeader';

it('titre = section, nom accessible avec l’organisation, actions, aucune recherche', () => {
  render(<OrgPageHeader title="Projets" orgName="Nova Studio" actions={<button>Créer</button>} />);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Projets, Nova Studio');
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Créer']);
});
