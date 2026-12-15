import type React from 'react';
import { useNavigate } from 'react-router';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { useActiveOrganization } from '@/modules/organizations';
import { PageHeading } from '@/components/ui/typography';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useT } from '@/i18n/useT';

/** Deux initiales au plus, prises sur les deux premiers mots du nom. */
const orgInitials =(name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');

interface OrgMarkProps {
  name: string;
  avatarUrl?: string | null;
}

/** Pastille de l'organisation : son logo, sinon ses initiales. */
const OrgMark: React.FC<OrgMarkProps> = ({ name, avatarUrl }) => (
  <span
    aria-hidden="true"
    className="w-5 h-5 rounded-[5px] shrink-0 overflow-hidden inline-flex items-center justify-center bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-surface))] text-[10px] font-semibold leading-none"
  >
    {avatarUrl ? <img src={avatarUrl} alt="" className="w-full h-full object-cover" /> : orgInitials(name)}
  </span>
);

interface OrgPageHeaderProps {
  /** Titre de la page : le libellé de la section ouverte. */
  title: string;
  /** Ligne d'appoint à côté du nom (« 12 membres · Architecture »). */
  meta: string;
  /** Actions à droite (la cloche). */
  actions?: React.ReactNode;
}

/**
 * En-tête desktop de l'espace entreprise : l'organisation en fil d'Ariane
 * (sélecteur quand on en a plusieurs), la section ouverte en titre.
 */
const OrgPageHeader: React.FC<OrgPageHeaderProps> = ({ title, meta, actions }) => {
  const { t: tOrg } = useT('org');
  const navigate = useNavigate();
  const { activeOrg, organizations, setActiveOrgId } = useActiveOrganization();
  if (!activeOrg) return null;

  const orgLabel = (
    <>
      <OrgMark name={activeOrg.name} avatarUrl={activeOrg.avatarUrl} />
      <span className="truncate font-medium text-[rgb(var(--color-text-primary))]">{activeOrg.name}</span>
    </>
  );

  return (
    <header className="hidden md:flex items-end gap-3 mb-6">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm text-[rgb(var(--color-text-muted))] mb-1 min-w-0">
          {organizations.length > 1 ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={tOrg('switcher.change', { name: activeOrg.name })}
                className="flex items-center gap-2 min-w-0 -mx-1.5 px-1.5 py-0.5 rounded-md hover:bg-[rgb(var(--color-hover))] transition-colors"
              >
                {orgLabel}
                <ChevronDown size={14} aria-hidden="true" className="shrink-0" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-[220px]">
                <DropdownMenuLabel>{tOrg('switcher.myOrgs')}</DropdownMenuLabel>
                {organizations.map((org) => (
                  <DropdownMenuItem
                    key={org.id}
                    onClick={() => { setActiveOrgId(org.id); navigate('/entreprise'); }}
                  >
                    <OrgMark name={org.name} avatarUrl={org.avatarUrl} />
                    <span className="truncate">{org.name}</span>
                    {org.id === activeOrg.id && <Check size={14} aria-hidden="true" className="ml-auto" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate('/entreprise/onboarding')}>
                  <Plus size={14} aria-hidden="true" /> {tOrg('switcher.createOrJoin')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="flex items-center gap-2 min-w-0">{orgLabel}</span>
          )}
          <span aria-hidden="true">·</span>
          <span className="truncate">{meta}</span>
        </div>
        {/* Nom accessible « Aperçu, Nova Studio » : le fil d'Ariane est visuel,
            le titre garde l'organisation pour qui n'en lit que le titre. */}
        <PageHeading variant="compact" className="truncate tracking-tight">
          {title}
          <span className="sr-only">, {activeOrg.name}</span>
        </PageHeading>
      </div>
      {actions}
    </header>
  );
};

export default OrgPageHeader;
