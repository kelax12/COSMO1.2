// ═══════════════════════════════════════════════════════════════════
// Menu compte : le bas de la barre latérale (mig. 270, lot 2, maquettes
// 382, 396 et 411).
//
// L'avatar remplace l'icône Paramètres. Menu : en-tête avatar et nom (pas
// d'e-mail), Profil, Boîte de réception, Paramètres,
// Statistiques, Déconnexion (« Quitter la démo » en démo).
// ❌ Jamais d'icône devant le texte (décision d'Axel).
// La bulle de la boîte et la confirmation de déconnexion vivent dans
// `AccountOverlays` (partagées avec la feuille « Plus » mobile) : ce menu les
// demande par les mêmes évènements (`open-inbox`, `open-logout-confirm`).
// ═══════════════════════════════════════════════════════════════════
import React from 'react';
import { useNavigate } from 'react-router';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import UserAvatar from '@/components/UserAvatar';
import { useT } from '@/i18n/useT';
import { prefetchRoute } from '@/lib/route-prefetch';
import { PROFILE_ENABLED } from '@/lib/profile-flag';
import { useAuth } from '@/modules/auth/AuthContext';
import { usePendingRequestCount } from '@/modules/friends';
import { useInboxPendingCount } from '../inbox/useInboxItems';
import { accountAnchorRef } from './account-anchor';

interface AccountMenuProps {
  /** Œil ouvert : le nom sous l'avatar (maquette 382). */
  showLabel: boolean;
  /** Barre d'entreprise : avatar et nom sur une ligne. */
  row?: boolean;
  /** Entrées d'aide propres à l'espace entreprise (guide, raccourcis). */
  help?: { label: string; onSelect: () => void }[];
}

const request = (name: 'open-inbox' | 'open-logout-confirm') => () => window.dispatchEvent(new CustomEvent(name));

/** Compteur d'une entrée : chiffre sobre à droite du libellé, jamais une icône. */
const Count: React.FC<{ value: number; label: string }> = ({ value, label }) =>
  value > 0 ? (
    <span
      className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-semibold flex items-center justify-center tabular-nums"
      aria-label={label}
    >
      {value > 99 ? '99+' : value}
    </span>
  ) : null;

const AccountMenu: React.FC<AccountMenuProps> = ({ showLabel, row = false, help = [] }) => {
  const { t, tp } = useT('common');
  const inboxCount = useInboxPendingCount();
  // Monde entreprise : la boîte mêle amis et partages perso, l'avatar ne porte
  // pas son nombre (l'entrée « Boîte de réception » du menu le garde).
  const avatarCount = row ? 0 : inboxCount;
  const friendRequestCount = usePendingRequestCount();
  const { user, isDemo } = useAuth();
  const navigate = useNavigate();
  const name = user?.name ?? t('nav.userFallback');

  const go = (to: string) => navigate(to);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* `asChild` et un div, comme `NavItemLink` : un <button> natif
            grossissait l'item par rapport aux liens voisins. */}
        <div
          ref={accountAnchorRef}
          role="button"
          tabIndex={0}
          title={showLabel ? undefined : name}
          className={`sidebar-item cursor-pointer ${row && showLabel ? '!px-2 !py-1.5' : `justify-center px-0 ${showLabel ? 'flex-col !gap-1' : ''}`}`}
          onMouseEnter={() => prefetchRoute('/settings')}
        >
          {/* Nom accessible par le contenu, pas par `aria-label` : un
              `aria-label` doit contenir tout le texte visible (axe 4.14,
              label-content-name-mismatch), initiales et pastille comprises.
              Les initiales et la pastille sont donc masquées, leur sens est
              dit en texte. */}
          <span className="sr-only">
            {[t('nav.account.menuLabel'), avatarCount > 0 ? tp('nav.badge.inbox', avatarCount) : null]
              .filter(Boolean)
              .join(', ')}
          </span>
          <div className="relative" aria-hidden="true">
            <UserAvatar size={28} />
            {avatarCount > 0 && (
              <span
                className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] rounded-full min-w-4 h-4 px-1 flex items-center justify-center ring-2 ring-[rgb(var(--nav-bg))]"
              >
                {avatarCount > 9 ? '9+' : avatarCount}
              </span>
            )}
          </div>
          {showLabel && <span className={row ? 'text-sm truncate' : 'text-[10px] leading-tight truncate max-w-full'}>{name}</span>}
        </div>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" sideOffset={8} className="w-60">
        <DropdownMenuLabel className="flex items-center gap-2.5 py-2">
          <UserAvatar size={32} />
          <span className="truncate font-semibold">{name}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={request('open-inbox')}>
          {t('nav.account.inbox')}
          <Count value={inboxCount} label={tp('nav.badge.inbox', inboxCount)} />
        </DropdownMenuItem>
        {PROFILE_ENABLED && (
          <DropdownMenuItem onSelect={() => go('/profile')} onMouseEnter={() => prefetchRoute('/profile')}>
            {t('nav.account.profile')}
            <Count value={friendRequestCount} label={tp('nav.badge.pendingRequest', friendRequestCount)} />
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => go('/statistics')} onMouseEnter={() => prefetchRoute('/statistics')}>
          {t('nav.statistics')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => go('/settings')} onMouseEnter={() => prefetchRoute('/settings')}>
          {t('nav.settings')}
        </DropdownMenuItem>
        {help.length > 0 && <DropdownMenuSeparator />}
        {help.map(({ label, onSelect }) => (
          <DropdownMenuItem key={label} onSelect={onSelect}>{label}</DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={request('open-logout-confirm')} className="text-[rgb(var(--color-error))] focus:text-[rgb(var(--color-error))]">
          {isDemo ? t('nav.account.quitDemo') : t('nav.logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default AccountMenu;
