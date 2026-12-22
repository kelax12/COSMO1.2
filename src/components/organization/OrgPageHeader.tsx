import type React from 'react';
import { PageHeading } from '@/components/ui/typography';

interface OrgPageHeaderProps {
  /** Titre de la page : le libellé de la section ouverte. */
  title: string;
  orgName: string;
  /** À droite : la cloche, puis « Créer » sur l'Aperçu. */
  actions?: React.ReactNode;
}

/**
 * En-tête desktop de l'espace entreprise : 56 px, le titre à gauche, les
 * actions à droite. L'organisation (nom, sélecteur) vit en haut de la barre de
 * gauche (`OrgSidebar`). La recherche s'ouvre par Ctrl K, sans bouton.
 */
const OrgPageHeader: React.FC<OrgPageHeaderProps> = ({ title, orgName, actions }) => (
  <header data-org-header="" className="hidden md:flex items-center gap-2 h-14 mb-4">
    {/* Nom accessible « Aperçu, Nova Studio » : le titre garde
        l'organisation pour qui n'en lit que le titre. */}
    <PageHeading variant="compact" className="mr-auto truncate tracking-tight">
      {title}
      <span className="sr-only">, {orgName}</span>
    </PageHeading>
    {actions}
  </header>
);

export default OrgPageHeader;
