import type React from 'react';
import { Search } from 'lucide-react';
import { PageHeading } from '@/components/ui/typography';
import { useT } from '@/i18n/useT';

interface OrgPageHeaderProps {
  /** Titre de la page : le libellé de la section ouverte. */
  title: string;
  orgName: string;
  /** Ouvre la palette de recherche. */
  onSearch: () => void;
  /** À droite de la recherche : la cloche, puis « Créer ». */
  actions?: React.ReactNode;
}

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

/**
 * En-tête desktop de l'espace entreprise : 56 px, le titre à gauche, puis
 * recherche, cloche et « Créer ». L'organisation (nom, sélecteur) vit en haut
 * de la barre de gauche (`OrgSidebar`).
 */
const OrgPageHeader: React.FC<OrgPageHeaderProps> = ({ title, orgName, onSearch, actions }) => {
  const { t } = useT('orgAdmin');
  return (
    <header data-org-header="" className="hidden md:flex items-center gap-2 h-14 mb-4">
      {/* Nom accessible « Aperçu, Nova Studio » : le titre garde
          l'organisation pour qui n'en lit que le titre. */}
      <PageHeading variant="compact" className="truncate tracking-tight">
        {title}
        <span className="sr-only">, {orgName}</span>
      </PageHeading>
      <button
        type="button"
        onClick={onSearch}
        aria-keyshortcuts="Control+K Meta+K"
        className="ml-auto h-9 px-3 lg:w-56 shrink-0 inline-flex items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] text-sm text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] transition-colors"
      >
        <Search size={16} aria-hidden="true" className="shrink-0" />
        <span>{t('sideNav.search')}</span>
        <kbd aria-hidden="true" className="ml-auto pl-2 hidden lg:inline font-sans text-xs">{IS_MAC ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>
      {actions}
    </header>
  );
};

export default OrgPageHeader;
