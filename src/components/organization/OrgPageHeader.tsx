import type React from 'react';
import { Suspense } from 'react';
import { ChevronsUpDown } from 'lucide-react';
import { useActiveOrganization } from '@/modules/organizations';
import { PageHeading } from '@/components/ui/typography';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { OrgMark } from './OrgMark';

// Le menu (Radix) vit dans son propre chunk : `OrganizationPage` a un plafond
// propre (`check:bundle`). Pendant son chargement, le même libellé, inerte.
const OrgSwitcherMenu = lazyWithRetry(() => import('./OrgSwitcherMenu'));

const TRIGGER = 'group flex items-center gap-2 min-w-0 -mx-1.5 px-1.5 py-1 rounded-md hover:bg-[rgb(var(--color-hover))] data-[state=open]:bg-[rgb(var(--color-hover))] transition-colors';

interface OrgPageHeaderProps {
  /** Titre de la page : le libellé de la section ouverte. */
  title: string;
  /** Ligne d'appoint à côté du nom (« 12 membres · Architecture »). */
  meta: string;
  /** Actions à droite (la cloche). */
  actions?: React.ReactNode;
}

/**
 * En-tête desktop de l'espace entreprise, sur une ligne : la section ouverte
 * en titre, l'organisation (sélecteur), son effectif et les actions.
 */
const OrgPageHeader: React.FC<OrgPageHeaderProps> = ({ title, meta, actions }) => {
  const { activeOrg } = useActiveOrganization();
  if (!activeOrg) return null;

  // Toujours un menu, même avec une seule organisation : il propose « Créer ou
  // rejoindre ». L'icône de bascule dit qu'on peut changer.
  const orgLabel = (
    <>
      <OrgMark name={activeOrg.name} avatarUrl={activeOrg.avatarUrl} />
      <span className="truncate font-medium text-[rgb(var(--color-text-primary))]">{activeOrg.name}</span>
      <ChevronsUpDown size={14} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))] group-hover:text-[rgb(var(--color-text-primary))] transition-colors" />
    </>
  );

  // Une seule ligne : la section en titre, puis l'organisation (sélecteur),
  // son effectif et la cloche, regroupés à droite.
  return (
    <header className="hidden md:flex items-center gap-4 mt-3 mb-2">
      {/* Nom accessible « Aperçu, Nova Studio » : le titre garde
          l'organisation pour qui n'en lit que le titre. */}
      <PageHeading variant="compact" className="truncate tracking-tight">
        {title}
        <span className="sr-only">, {activeOrg.name}</span>
      </PageHeading>
      <div className="ml-auto flex items-center gap-2 text-sm text-[rgb(var(--color-text-muted))] min-w-0">
        <Suspense fallback={<span className={TRIGGER}>{orgLabel}</span>}>
          <OrgSwitcherMenu triggerClassName={TRIGGER}>{orgLabel}</OrgSwitcherMenu>
        </Suspense>
        <span aria-hidden="true">·</span>
        <span className="truncate">{meta}</span>
        {actions && <span className="ml-1 shrink-0">{actions}</span>}
      </div>
    </header>
  );
};

export default OrgPageHeader;
