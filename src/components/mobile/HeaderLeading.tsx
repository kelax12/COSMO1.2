import React from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { navigateWithTransition } from '@/lib/view-nav';
import { useT } from '@/i18n/useT';

/** Évènement écouté par `MobileTabBar`, qui monte la feuille du menu. */
export const OPEN_MOBILE_MENU = 'open-mobile-menu';

const HIT = 'flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]';

/**
 * L'avatar en tête de page : il ouvre le menu (Objectifs, Statistiques,
 * Paramètres, déconnexion). C'est le SEUL accès mobile à ces écrans.
 */
export const AvatarMenuButton: React.FC = () => {
  const { t } = useT('common');
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      data-mobile-menu-button
      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_MOBILE_MENU))}
      className={`${HIT} -ml-[5px]`}
    >
      {/* Nom par le contenu : un `aria-label` à côté d'initiales visibles casse WCAG 2.5.3. */}
      <UserAvatar size={34} />
      <span className="sr-only">{t('nav.moreOptions')}</span>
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
