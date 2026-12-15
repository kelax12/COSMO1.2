import type { ReactNode } from 'react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { useT } from '@/i18n/useT';

/**
 * Aperçu au survol (et au focus) d'une pastille d'onglet entreprise. Chargé à
 * part (`lazy` dans `OrgTabBadge`) : le tooltip Radix n'entre pas dans le chunk
 * `OrganizationPage`, qui a un plafond propre. La pastille s'affiche sans lui.
 */
const OrgTabBadgePreview = ({ badge, items, title, hidden, side }: {
  badge: ReactNode;
  items: string[];
  title: string;
  hidden: number;
  side: 'bottom' | 'left';
}) => {
  const { tp: tpOrgAdmin } = useT('orgAdmin');
  return (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent side={side} className="max-w-[260px]">
        <p className="font-semibold mb-1">{title}</p>
        <ul className="space-y-0.5">
          {items.map((label) => (
            <li key={label} className="truncate">· {label}</li>
          ))}
        </ul>
        {hidden > 0 && (
          <p className="mt-1 opacity-70">{tpOrgAdmin('page.badgePreviewMore', hidden)}</p>
        )}
      </TooltipContent>
    </Tooltip>
  );
};

export default OrgTabBadgePreview;
