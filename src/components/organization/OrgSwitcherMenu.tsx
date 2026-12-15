import type React from 'react';
import { useNavigate } from 'react-router';
import { Check, Plus } from 'lucide-react';
import { useActiveOrganization } from '@/modules/organizations';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useT } from '@/i18n/useT';
import { OrgMark } from './OrgMark';

/**
 * Menu du fil d'Ariane entreprise : changer d'organisation, en créer ou en
 * rejoindre une. Chargé à part (`lazy` dans `OrgPageHeader`) : le chunk
 * `OrganizationPage` a un plafond propre, le menu n'y entre pas.
 */
const OrgSwitcherMenu: React.FC<{ triggerClassName: string; children: React.ReactNode }> = ({ triggerClassName, children }) => {
  const { t: tOrg } = useT('org');
  const navigate = useNavigate();
  const { activeOrg, organizations, setActiveOrgId } = useActiveOrganization();
  if (!activeOrg) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={tOrg('switcher.change', { name: activeOrg.name })} className={triggerClassName}>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[220px]">
        <DropdownMenuLabel>{tOrg('switcher.myOrgs')}</DropdownMenuLabel>
        {organizations.map((org) => (
          <DropdownMenuItem
            key={org.id}
            onClick={() => {
              if (org.id !== activeOrg.id) setActiveOrgId(org.id);
              navigate('/entreprise');
            }}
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
  );
};

export default OrgSwitcherMenu;
