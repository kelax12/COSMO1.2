import React from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { navigateWithTransition } from '@/lib/view-nav';
import { useT } from '@/i18n/useT';
import { useMenuSignal } from './menu-signal.store';

/** Évènement écouté par `MobileTabBar`, qui monte la feuille du menu. */
export const OPEN_MOBILE_MENU = 'open-mobile-menu';

const HIT = 'flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]';

/**
 * L'avatar en tête de page : il ouvre le menu (Entreprise, Statistiques,
 * Paramètres, déconnexion). C'est le SEUL accès mobile à ces écrans, d'où le
 * nombre de décisions d'entreprise en attente, ou un point pour du nouveau.
 */
export const AvatarMenuButton: React.FC = () => {
  const { t, tp } = useT('common');
  const { decisions, news } = useMenuSignal();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      data-mobile-menu-button
      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_MOBILE_MENU))}
      className={`${HIT} relative -ml-[5px]`}
    >
      {/* Nom par le contenu : un `aria-label` à côté d'initiales visibles casse WCAG 2.5.3. */}
      <UserAvatar size={34} />
      <span className="sr-only">{t('nav.moreOptions')}</span>
      {decisions > 0 ? (
        <span className="absolute -right-0.5 top-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-caption font-semibold leading-none text-white ring-2 ring-[rgb(var(--color-background))]">
          <span aria-hidden="true">{decisions > 9 ? '9+' : decisions}</span>
          <span className="sr-only">, {tp('nav.badge.decision', decisions)}</span>
        </span>
      ) : news && (
        <span className="absolute right-0.5 top-1 size-2.5 rounded-full bg-red-600 ring-2 ring-[rgb(var(--color-background))]">
          <span className="sr-only">, {t('nav.badge.orgNews')}</span>
        </span>
      )}
    </button>
  );
};

/** Retour vers l'accueil, pour les écrans ouverts depuis le menu de l'avatar. */
export const BackButton: React.FC<{ to?: string }> = ({ to = '/dashboard' }) => {
  const { t } = useT('common');
  const navigate = useNavigate();
  return (
    <button
      type="button"
      aria-label={t('nav.back')}
      onClick={() => navigateWithTransition(navigate, to, 'pop')}
      className={`${HIT} -ml-3 -mr-2 text-[rgb(var(--color-text-primary))]`}
    >
      <ChevronLeft size={28} aria-hidden="true" />
    </button>
  );
};
