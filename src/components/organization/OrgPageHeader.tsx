import type React from 'react';
import { PageHeading } from '@/components/ui/typography';

interface OrgPageHeaderProps {
  /** Titre de la page : le libellé de la section ouverte. */
  title: string;
  orgName: string;
  /** Sous le titre : la date, sur l'Aperçu. */
  subtitle?: string;
  /** À droite : la cloche, puis « Créer » sur l'Aperçu. */
  actions?: React.ReactNode;
}

/**
 * En-tête desktop de l'espace entreprise : 56 px, le titre à gauche, les
 * actions à droite. L'organisation (nom, sélecteur) vit en haut de la barre de
 * gauche (`OrgSidebar`). La recherche s'ouvre par Ctrl K, sans bouton.
 */
const OrgPageHeader: React.FC<OrgPageHeaderProps> = ({ title, subtitle, orgName, actions }) => (
  <header data-org-header="" className={`hidden md:flex items-center gap-2 min-h-14 mb-4 ${subtitle ? 'pt-5' : ''}`}>
    {/* Nom accessible « Aperçu, Nova Studio » : le titre garde
        l'organisation pour qui n'en lit que le titre. */}
    <div className="mr-auto min-w-0">
      <PageHeading variant="compact" className="truncate tracking-tight">
        {title}
        <span className="sr-only">, {orgName}</span>
      </PageHeading>
      {subtitle && <p className="text-sm text-[rgb(var(--color-text-muted))]">{subtitle}</p>}
    </div>
    {actions}
  </header>
);

export default OrgPageHeader;
