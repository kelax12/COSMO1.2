import { Suspense, type ReactNode } from 'react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { orgNavWidth, readOrgNavFolded } from '@/components/organization/use-org-nav-fold';

// Ses catalogues voyagent avec elle (hôte déclaré dans
// `scripts/i18n-shell-namespaces.mjs`).
const OrgSidebar = lazyWithRetry(() => import('@/components/organization/OrgSidebar'), ['org', 'orgAdmin', 'overlays', 'tasks']);

// Pastille de l'onglet « Entreprise » (mobile). Déclarée ici, hôte de
// catalogues : un compte sans organisation n'en télécharge rien.
export const OrgTabBadge = lazyWithRetry(() => import('@/components/organization/OrgTabBadge'), ['org', 'orgAdmin', 'overlays']);

/**
 * La barre latérale montée : UNE à la fois. Celle de l'entreprise sur
 * `/entreprise/*`, la barre perso (`children`) ailleurs. L'attente a la largeur
 * de la barre qui arrive : rien ne saute.
 */
const SidebarSlot = ({ org, children }: { org: boolean; children: ReactNode }) =>
  org ? (
    <Suspense fallback={<aside aria-hidden="true" className={`${orgNavWidth(readOrgNavFolded())} shrink-0 nav-container border-r`} />}>
      <OrgSidebar />
    </Suspense>
  ) : children;

export default SidebarSlot;
