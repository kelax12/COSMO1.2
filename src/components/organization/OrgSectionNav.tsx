import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Search } from 'lucide-react';
import { useT } from '@/i18n/useT';
import TouchTarget from '@/components/mobile/TouchTarget';
import { navEntryOf } from './org-sections';
import { useApercuDecisions } from './apercu-decisions.hooks';
import { useProjectShortcuts } from './org-page.hooks';
import type { OrgAccess } from './use-org-access';
import { useOrgNavItems } from './use-org-nav-items';

interface Props {
  orgId: string;
  userId: string | undefined;
  access: OrgAccess;
  /** Section servie ; Personnes et Équipes partagent l'entrée « Équipes ». */
  activeId: string;
  onSearch: () => void;
}

const TAB = 'flex min-h-touch shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-body';

/**
 * Sections de l'espace entreprise sur MOBILE : une rangée d'onglets en texte,
 * toutes visibles sans ouvrir de menu. Mêmes entrées et même ordre que la barre
 * de gauche du desktop (`useOrgNavItems`), puis les projets épinglés.
 */
const OrgSectionNav = ({ orgId, userId, access, activeId, onSearch }: Props) => {
  const { t, tp } = useT('orgAdmin');
  const items = useOrgNavItems(access);
  const { pinned } = useProjectShortcuts(orgId, userId);
  const decisions = useApercuDecisions(orgId, userId).count;
  const entryId = navEntryOf(activeId);
  const activeRef = useRef<HTMLAnchorElement>(null);

  // L'onglet ouvert reste à l'écran, sans jamais faire défiler la page.
  useLayoutEffect(() => {
    const tab = activeRef.current;
    const row = tab?.parentElement;
    if (tab && row) row.scrollLeft = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
  }, [entryId, items.length, decisions]);

  return (
    <nav
      aria-label={t('sideNav.label')}
      className="-mx-gutter mb-4 flex gap-5 overflow-x-auto overscroll-x-contain border-b border-[rgb(var(--color-border-muted))] px-gutter hide-scrollbar md:hidden"
    >
      {items.map(({ id, label, href }) => {
        const active = id === entryId;
        return (
          <Link
            key={id}
            ref={active ? activeRef : undefined}
            to={href}
            aria-current={active ? 'page' : undefined}
            className={`${TAB} ${active
              ? 'border-[rgb(var(--color-text-primary))] font-semibold text-[rgb(var(--color-text-primary))]'
              : 'border-transparent font-medium text-[rgb(var(--color-text-muted))]'}`}
          >
            {label}
            {id === 'overview' && decisions > 0 && (
              <>
                <span aria-hidden="true" data-org-decisions="" className="text-label tabular-nums text-[rgb(var(--color-text-muted))]">
                  {decisions > 99 ? '99+' : decisions}
                </span>
                <span className="sr-only">{tp('orgNav.decisions', decisions)}</span>
              </>
            )}
          </Link>
        );
      })}
      {pinned.map((item) => (
        <Link key={item.id} to={item.href} className={`${TAB} border-transparent font-medium text-[rgb(var(--color-text-muted))]`}>
          <span className={`size-2 rounded-full ${item.dotClass}`} aria-hidden="true" />
          {item.label}
        </Link>
      ))}
      <TouchTarget aria-label={t('sideNav.search')} onClick={onSearch} className="-ml-2 shrink-0">
        <Search size={19} aria-hidden="true" />
      </TouchTarget>
    </nav>
  );
};

export default OrgSectionNav;
