import type React from 'react';
import { Link, useLocation } from 'react-router';
import { Bug, ChevronsLeft, ChevronsRight, ChevronsUpDown, House, Pin, PinOff } from 'lucide-react';
import AccountMenu from '@/components/layout/AccountMenu';
import SyncStatusIndicator from '@/components/SyncStatusIndicator';
import ThemeToggle from '@/components/ThemeToggle';
import { useAuth } from '@/modules/auth/AuthContext';
import { useActiveOrganization, type MyOrganization } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import { OrgMark } from './OrgMark';
import OrgSwitcherMenu from './OrgSwitcherMenu';
import { navEntryOf, type OrgNavItem } from './org-sections';
import { useProjectShortcuts } from './org-page.hooks';
import { useApercuDecisions } from './apercu-decisions.hooks';
import { useOrgAccess } from './use-org-access';
import { useOrgNavItems } from './use-org-nav-items';
import { orgNavWidth, readOrgNavFolded, useOrgNavFold } from './use-org-nav-fold';

const ITEM = 'relative flex items-center gap-2.5 h-9 rounded-lg text-sm transition-colors';
const IDLE = 'text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]';
const ACTIVE = 'bg-[rgb(var(--color-hover))] font-semibold text-[rgb(var(--color-text-primary))]';
const ICON_BUTTON = 'size-9 shrink-0 rounded-lg flex items-center justify-center text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] transition-colors';

const itemClass = (folded: boolean, active = false) =>
  `${ITEM} ${folded ? 'justify-center px-0' : 'px-2.5'} ${active ? ACTIVE : IDLE}`;

const emit = (name: string) => () => window.dispatchEvent(new CustomEvent(name));

/** Une section. La pastille n'existe que sur Aperçu (`decisions`). */
const SectionLink: React.FC<{ item: OrgNavItem; active: boolean; folded: boolean; decisions: number }> = ({ item, active, folded, decisions }) => {
  const { tp } = useT('orgAdmin');
  const { id, label, Icon, href } = item;
  return (
    <li>
      <Link
        to={href}
        data-guide-id={`nav-${id}`}
        aria-current={active ? 'page' : undefined}
        title={folded ? label : undefined}
        className={itemClass(folded, active)}
      >
        <Icon size={18} aria-hidden="true" className="shrink-0" />
        <span className={folded ? 'sr-only' : 'flex-1 min-w-0 truncate'}>{label}</span>
        {decisions > 0 && (
          <>
            <span
              aria-hidden="true"
              data-org-decisions=""
              className={`min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[11px] font-semibold tabular-nums inline-flex items-center justify-center ${folded ? 'absolute top-0 right-0.5' : ''}`}
            >
              {decisions > 99 ? '99+' : decisions}
            </span>
            <span className="sr-only">{tp('orgNav.decisions', decisions)}</span>
          </>
        )}
      </Link>
    </li>
  );
};

/** Projets épinglés, et le projet ouvert à épingler d'un clic. */
const PinnedProjects: React.FC<{ orgId: string; userId: string | undefined; folded: boolean }> = ({ orgId, userId, folded }) => {
  const { t } = useT('orgAdmin');
  const { pinned, pinnable, toggle } = useProjectShortcuts(orgId, userId);
  if (pinned.length === 0 && (!pinnable || folded)) return null;
  return (
    <div className="mt-4" data-org-pins="">
      <p id="org-pins-label" className={folded ? 'sr-only' : 'px-2.5 pb-1 text-[11px] font-semibold text-[rgb(var(--color-text-muted))]'}>
        {t('sideNav.groupPinned')}
      </p>
      <ul aria-labelledby="org-pins-label" className="space-y-0.5">
        {pinned.map((p) => (
          <li key={p.id} className="group flex items-center">
            <Link to={p.href} title={p.label} className={`flex-1 min-w-0 ${itemClass(folded)}`}>
              <span className="w-[18px] shrink-0 flex justify-center" aria-hidden="true">
                <span className={`size-2 rounded-full ${p.dotClass}`} />
              </span>
              <span className={folded ? 'sr-only' : 'flex-1 min-w-0 truncate'}>{p.label}</span>
            </Link>
            {!folded && (
              <button
                type="button"
                onClick={() => toggle(p.id)}
                aria-label={t('sideNav.unpin', { name: p.label })}
                title={t('sideNav.unpin', { name: p.label })}
                className={`${ICON_BUTTON} opacity-0 group-hover:opacity-100 focus-visible:opacity-100`}
              >
                <PinOff size={14} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
        {pinnable && !folded && (
          <li>
            <button
              type="button"
              onClick={() => toggle(pinnable.id)}
              aria-label={t('sideNav.pin', { name: pinnable.label })}
              className={`w-full ${itemClass(false)}`}
            >
              <Pin size={16} aria-hidden="true" className="shrink-0 mx-px" />
              <span className="truncate">{t('orgNav.pinCurrent')}</span>
            </button>
          </li>
        )}
      </ul>
    </div>
  );
};

/** Pied de la barre : sortir vers le perso, réglages d'affichage, compte. */
const SidebarFooter: React.FC<{ folded: boolean }> = ({ folded }) => {
  const { t } = useT('orgAdmin');
  const { t: tCommon } = useT('common');
  return (
    <div className="border-t p-2 space-y-1" style={{ borderColor: 'rgb(var(--nav-border))' }}>
      <Link to="/dashboard" title={folded ? t('orgNav.persoSpace') : undefined} className={itemClass(folded)}>
        <House size={18} aria-hidden="true" className="shrink-0" />
        <span className={folded ? 'sr-only' : 'truncate'}>{t('orgNav.persoSpace')}</span>
      </Link>
      <div className={`flex items-center gap-2 py-1 ${folded ? 'flex-col' : 'px-2.5'}`}>
        <ThemeToggle className="shrink-0" />
        <span className={folded ? '' : 'ml-auto min-w-0'}><SyncStatusIndicator compact /></span>
        <button
          type="button"
          onClick={emit('open-bug-report')}
          title={tCommon('nav.bugReport')}
          aria-label={tCommon('nav.bugReport')}
          className="size-7 shrink-0 rounded-lg flex items-center justify-center text-[rgb(var(--color-text-muted))] hover:text-red-500 transition-colors"
        >
          <Bug size={14} aria-hidden="true" />
        </button>
      </div>
      <AccountMenu
        showLabel={!folded}
        row
        help={[
          { label: t('orgNav.guide'), onSelect: emit('open-org-guide') },
          { label: t('orgNav.shortcuts'), onSelect: emit('open-shortcuts-help') },
        ]}
      />
    </div>
  );
};

const Sidebar: React.FC<{ org: MyOrganization }> = ({ org }) => {
  const { t } = useT('orgAdmin');
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [folded, toggleFold] = useOrgNavFold();
  const items = useOrgNavItems(useOrgAccess(org, user?.id));
  const decisions = useApercuDecisions(org.id, user?.id).count;
  const activeId = navEntryOf(pathname.split('/')[2] || 'overview');
  const foldLabel = t(folded ? 'sideNav.expand' : 'sideNav.collapse');
  const FoldIcon = folded ? ChevronsRight : ChevronsLeft;

  return (
    <aside
      data-org-sidebar=""
      data-folded={folded}
      className={`${orgNavWidth(folded)} shrink-0 nav-container border-r flex flex-col overflow-x-hidden transition-[width] duration-200 motion-reduce:transition-none`}
    >
      <div className={`flex items-center gap-1 p-2 ${folded ? 'flex-col' : 'h-14'}`}>
        <OrgSwitcherMenu
          triggerClassName={`group flex items-center gap-2 h-10 rounded-lg hover:bg-[rgb(var(--color-hover))] data-[state=open]:bg-[rgb(var(--color-hover))] transition-colors ${folded ? 'w-10 justify-center' : 'flex-1 min-w-0 px-2'}`}
        >
          <OrgMark name={org.name} avatarUrl={org.avatarUrl} />
          {!folded && (
            <>
              <span className="truncate text-sm font-semibold text-[rgb(var(--color-text-primary))]">{org.name}</span>
              <ChevronsUpDown size={14} aria-hidden="true" className="ml-auto shrink-0 text-[rgb(var(--color-text-muted))]" />
            </>
          )}
        </OrgSwitcherMenu>
        <button
          type="button"
          onClick={toggleFold}
          aria-label={foldLabel}
          aria-expanded={!folded}
          aria-keyshortcuts="["
          title={`${foldLabel} ( [ )`}
          className={ICON_BUTTON}
        >
          <FoldIcon size={16} aria-hidden="true" />
        </button>
      </div>

      <nav aria-label={t('sideNav.label')} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2 py-2">
        <ul className="space-y-0.5">
          {items.map((item) => (
            <SectionLink
              key={item.id}
              item={item}
              active={activeId === item.id}
              folded={folded}
              decisions={item.id === 'overview' ? decisions : 0}
            />
          ))}
        </ul>
        <PinnedProjects orgId={org.id} userId={user?.id} folded={folded} />
      </nav>

      <SidebarFooter folded={folded} />
    </aside>
  );
};

/**
 * La seule barre latérale de l'espace entreprise, sur ordinateur. Rendue par
 * `Layout` À LA PLACE de la barre perso sur `/entreprise/*` ; sur mobile, la
 * barre du bas et `OrgSectionSwitcher` tiennent ce rôle.
 */
const OrgSidebar: React.FC = () => {
  const { activeOrg } = useActiveOrganization();
  return activeOrg ? <Sidebar key={activeOrg.id} org={activeOrg} /> : <OrgSidebarPlaceholder />;
};

/** Même largeur, vide : le temps de connaître l'organisation, rien ne saute. */
const OrgSidebarPlaceholder = () => (
  <aside aria-hidden="true" className={`${orgNavWidth(readOrgNavFolded())} shrink-0 nav-container border-r`} />
);

export default OrgSidebar;
