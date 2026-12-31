import React from 'react';
import { useNavigate, useLocation } from 'react-router';
import { ChevronRight, Check, Plus } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { useInboxPendingCount } from '@/components/inbox/useInboxItems';
import { motion, AnimatePresence, type MotionValue } from 'framer-motion';
import { useAuth } from '@/modules/auth/AuthContext';
import { useMenuSignal } from '@/components/mobile/menu-signal.store';
import { prefetchRoute } from '@/lib/route-prefetch';
import { PROFILE_ENABLED } from '@/lib/profile-flag';
import { useBilling } from '@/modules/billing/billing.context';
import { PREMIUM_ENFORCED } from '@/modules/billing/premium-config';
import { useActiveOrganization } from '@/modules/organizations';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useBottomSheet } from '@/hooks/use-bottom-sheet';
import { useRecedeWhileOpen, useSheetMotion } from '@/components/mobile/mobile-motion';
import { createPortal } from 'react-dom';
import { navigateWithTransition } from '@/lib/view-nav';
import { useT } from '@/i18n/useT';
import { useModalA11y, mergeRefs } from '@/hooks/use-modal-a11y';

interface MobileMoreSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Le menu de l'avatar : ce qui n'a pas d'onglet. L'en-tête au nom du compte
 * ouvre les Paramètres, deux dalles ouvrent Entreprise et Statistiques, puis la
 * boîte de réception et le compte. ❌ Y remettre Habitudes ou Objectifs, qui ont
 * leur onglet, ou une ligne Paramètres (décision d'Axel).
 *
 * Le rouge est réservé à la déconnexion. ❌ Jamais d'icône devant le texte.
 *
 * La feuille est rendue par PORTAIL : elle vit sous MobileTabBar, DANS la
 * coque mobile qui recule derrière elle (point 12) ; rendue là, elle
 * reculerait avec elle.
 */
/** Ligne « Boîte de réception » (mig. 270, lot 2) avec son compteur. */
const InboxRow: React.FC<{ count: number; onClick: () => void }> = ({ count, onClick }) => {
  const { t, tp } = useT('common');
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 min-h-touch py-2.5 text-left transition-colors active:bg-[rgb(var(--color-hover))]"
    >
      <span className="flex-1 min-w-0 text-body font-medium text-[rgb(var(--color-text-primary))] leading-snug">
        {t('nav.account.inbox')}
      </span>
      {count > 0 && (
        <span
          aria-label={tp('nav.badge.inbox', count)}
          className="min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-semibold flex items-center justify-center tabular-nums shrink-0"
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
      <ChevronRight size={16} className="text-[rgb(var(--color-text-muted))] shrink-0" />
    </button>
  );
};

/** Lignes d'une fenêtre de `Layout` ou de la page, demandée par évènement. */
const EventRows: React.FC<{ rows: { label: string; event: string }[]; onPick: () => void }> = ({ rows, onPick }) => (
  <>
    {rows.map(({ label, event }) => (
      <React.Fragment key={event}>
        <button
          type="button"
          onClick={() => {
            onPick();
            window.dispatchEvent(new CustomEvent(event));
          }}
          className="w-full flex items-center gap-3 px-4 min-h-touch py-2.5 text-left active:bg-[rgb(var(--color-hover))] transition-colors"
        >
          <span className="flex-1 min-w-0 text-body font-medium text-[rgb(var(--color-text-primary))] leading-snug">{label}</span>
          <ChevronRight size={16} className="text-[rgb(var(--color-text-muted))] shrink-0" />
        </button>
        <div className="h-px bg-[rgb(var(--color-border-muted))] ml-4" />
      </React.Fragment>
    ))}
  </>
);

const DragHandle: React.FC<{ width: MotionValue<number> }> = ({ width }) => (
  <div className="m-on-tone flex shrink-0 justify-center pb-1 pt-2.5">
    <motion.div className="h-[5px] rounded-full bg-[rgb(var(--color-text-primary)/0.35)]" style={{ width }} />
  </div>
);

/** Un module du menu : une dalle à sa couleur, comme dans la feuille « Créer ». */
const ModuleTile = React.forwardRef<HTMLButtonElement, React.ComponentProps<'button'> & { module: 'org' | 'stats'; label: string; count?: number }>(
  ({ module, label, count = 0, ...props }, ref) => {
    const { tp } = useT('common');
    return (
      <button
        ref={ref}
        type="button"
        data-module={module}
        className="m-tile relative flex min-h-[96px] min-w-0 flex-col items-start justify-end rounded-[24px] p-4 text-left transition-transform active:scale-[0.97]"
        {...props}
      >
        <span className="max-w-full font-hero text-title font-bold leading-tight tracking-[-0.03em] [overflow-wrap:anywhere]">{label}</span>
        {count > 0 && (
          <span className="absolute right-3 top-3 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1.5 text-label font-semibold tabular-nums text-white">
            <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
            <span className="sr-only">, {tp('nav.badge.decision', count)}</span>
          </span>
        )}
      </button>
    );
  },
);
ModuleTile.displayName = 'ModuleTile';

const MobileMoreSheetPanel: React.FC<MobileMoreSheetProps> = ({ open, onOpenChange }) => {
  const sheetMotion = useSheetMotion();
  const { t } = useT('common');
  const { t: tOrg } = useT('org');
  const { user, isDemo } = useAuth();
  const inboxCount = useInboxPendingCount();
  const { isPremium } = useBilling();
  const { activeOrg: myOrg, organizations, setActiveOrgId } = useActiveOrganization();
  const navigate = useNavigate();
  const location = useLocation();

  const { decisions } = useMenuSignal();
  const manyOrgs = organizations.length > 1;

  const handleClose = () => onOpenChange(false);
  const { sheetRef, backdropOpacity, handleBarWidth, sheetDragProps } = useBottomSheet(handleClose);
  // C-53 — c'est le SEUL acces mobile a Entreprise, Statistiques, Parametres et a la
  // deconnexion : une feuille qui n'accueille pas le focus et qu'Echap ne ferme
  // pas y coute plus cher qu'ailleurs.
  const { ref: panelRef, dialogProps } = useModalA11y<HTMLDivElement>({
    open,
    onClose: handleClose,
    label: t('nav.moreOptions'),
  });

  // Même confirmation que le menu compte (Layout, `LogoutConfirmDialog`).
  const handleLogout = () => {
    handleClose();
    window.dispatchEvent(new CustomEvent('open-logout-confirm'));
  };

  // Même bulle que l'Aperçu et l'avatar, en feuille du bas (Layout).
  const handleInbox = () => {
    handleClose();
    window.dispatchEvent(new CustomEvent('open-inbox'));
  };

  const handleNav = (to: string) => {
    handleClose();
    navigateWithTransition(navigate, to, 'push');
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            // Ancre E2E : le voile sert de TEMOIN LOCAL a la mesure sous
            // mouvement reduit. Il est anime en opacite SEULE, donc sain par
            // construction ; s'il est eteint, c'est le harnais qui ne peint
            // pas, pas la feuille qui est cassee.
            data-mobile-more-sheet-backdrop
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
            style={{ opacity: backdropOpacity }}
            onClick={handleClose}
          />

          {/* Sheet */}
          <motion.div
            ref={mergeRefs(sheetRef, panelRef)}
            {...dialogProps}
            // Point d'ancrage stable pour les E2E (navTo dans e2e/fixtures.ts) :
            // sans scope, `getByRole('button', { name: /okr/i })` matchait aussi
            // les MobileCollapsible de la page RESTÉE derrière la feuille (le
            // Dashboard en a un dont le titre contient « OKR »), et `.first()`
            // cliquait un élément recouvert par la feuille → timeout.
            data-mobile-more-sheet
            // ⚠️ `useSheetMotion` et pas un `initial={{ y }}` en dur : sous
            // `prefers-reduced-motion`, Framer ne joue pas les transforms et
            // la valeur `initial` reste appliquee — la feuille s ouvrait
            // 100 % sous l ecran. Mesure (cf. mobile-motion.ts).
            {...sheetMotion}
            data-tone="home"
            className="fixed bottom-0 inset-x-0 z-50 flex flex-col overflow-hidden rounded-t-[28px] bg-[rgb(var(--tone))]"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            {...sheetDragProps}
          >
            <DragHandle width={handleBarWidth} />

            {/* Content */}
            <div className="flex flex-col px-gutter" data-scroll-area>

              {/* — Profil — maquette 225 : une ligne, plus une carte surélevée. */}
              <div className="m-on-tone pb-3">
                <button
                  type="button"
                  onPointerDown={() => prefetchRoute(PROFILE_ENABLED ? '/profile' : '/settings')}
                  onClick={() => handleNav(PROFILE_ENABLED ? '/profile' : '/settings')}
                  className="w-full flex items-center gap-3.5 px-1 min-h-[64px] active:bg-[rgb(var(--color-hover))] transition-colors"
                >
                  {/* L'en-tête EST l'entrée des Paramètres (décision d'Axel : pas de ligne en plus). */}
                  <UserAvatar size={48} />

                  {/* Name + email */}
                  <div className="flex-1 min-w-0 text-left">
                    <p className="m-headline-sm truncate">
                      {user?.name ?? t('nav.userFallback')}
                    </p>
                    <p className="text-label truncate mt-0.5">
                      <span className="font-semibold">{t(PROFILE_ENABLED ? 'nav.account.profile' : 'nav.settings')}</span>
                      {user?.email ? ` · ${user.email}` : ''}
                    </p>
                  </div>

                  {/* Premium badge or chevron */}
                  <div className="flex items-center gap-2 shrink-0">
                    {PREMIUM_ENFORCED && isPremium() && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 text-[11px] font-semibold uppercase tracking-wide">
                        {t('nav.premium')}
                      </span>
                    )}
                    <ChevronRight size={18} className="text-[rgb(var(--color-text-muted))]" />
                  </div>
                </button>
              </div>

              <div className="m-sheet flex flex-col gap-3">
              {/* Maquette 222 : la mention démo vit ici, plus en bandeau. */}
              {isDemo && (
                <button
                  type="button"
                  onClick={() => handleNav('/signup')}
                  className="w-full flex items-center px-1 min-h-touch text-left text-body font-medium text-[rgb(var(--color-accent))]"
                >
                  {t('nav.demoCreateAccount')}
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5 [&>:only-child]:col-span-2">
                {/* Plusieurs organisations : la dalle ouvre le choix, sinon l'espace. */}
                {myOrg && (manyOrgs ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><ModuleTile module="org" label={t('nav.enterprise')} count={decisions} /></DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-56">
                      <DropdownMenuLabel>{tOrg('switcher.myOrgs')}</DropdownMenuLabel>
                      {organizations.map((org) => (
                        <DropdownMenuItem key={org.id} onClick={() => { setActiveOrgId(org.id); handleNav('/entreprise'); }}>
                          <span className="truncate">{org.name}</span>
                          <span className="ml-auto flex items-center gap-1.5">
                            {org.id === myOrg.id && <Check size={14} aria-hidden="true" />}
                          </span>
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => handleNav('/entreprise/onboarding')}>
                        <Plus size={14} aria-hidden="true" /> {tOrg('switcher.createOrJoin')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <ModuleTile module="org" label={t('nav.enterprise')} count={decisions} onPointerDown={() => prefetchRoute('/entreprise')} onClick={() => handleNav('/entreprise')} />
                ))}
                <ModuleTile module="stats" label={t('nav.statistics')} onPointerDown={() => prefetchRoute('/statistics')} onClick={() => handleNav('/statistics')} />
              </div>

              {/* — Autre — Trois blocs flottants sont devenus UN groupe nommé.
                  « Inviter / rejoindre » reste monté que l'entrée « Entreprise »
                  existe ou non : c'est le point d'entrée de quelqu'un qui
                  n'appartient encore à aucune organisation. Les deux fenêtres
                  vivent dans Layout, on les demande par évènement. */}
              <div className="bg-[rgb(var(--color-surface))] rounded-[22px] overflow-hidden">
                <InboxRow count={inboxCount} onClick={handleInbox} />
                <div className="h-px bg-[rgb(var(--color-border-muted))] ml-4" />
                {PREMIUM_ENFORCED && (
                  <>
                    <button type="button" onClick={() => handleNav('/premium')} className="flex min-h-touch w-full items-center px-4 py-2.5 text-left text-body font-medium">{t('nav.premium')}</button>
                    <div className="h-px bg-[rgb(var(--color-border-muted))] ml-4" />
                  </>
                )}
                <EventRows
                  onPick={handleClose}
                  rows={[
                    // Le guide entreprise vit dans sa page : proposé seulement là où il s'ouvre.
                    ...(myOrg && location.pathname.startsWith('/entreprise') ? [{ label: tOrg('orgNavGuide'), event: 'open-org-guide' }] : []),
                    { label: tOrg('inviteJoin.navLabel'), event: 'open-invite-join' },
                    { label: t('nav.bugReport'), event: 'open-bug-report' },
                  ]}
                />

                {/* Maquette 94 : le SEUL rouge de la feuille. « Signaler un
                    bug » portait exactement la même tuile rouge, alors qu'il
                    ouvre un formulaire, là où celui-ci termine la session. */}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 min-h-touch py-2.5 text-left active:bg-red-50 dark:active:bg-red-900/20 transition-colors"
                >
                  <span className="flex-1 text-body font-medium text-[rgb(var(--color-error))]">
                    {isDemo ? t('nav.account.quitDemo') : t('nav.logout')}
                  </span>
                </button>
              </div>
              </div>

            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

/** Portail dans <body> et recul de l'écran (cf. le bloc en tête de fichier). */
const MobileMoreSheet: React.FC<MobileMoreSheetProps> = (props) => {
  useRecedeWhileOpen(props.open);
  if (typeof document === 'undefined') return null;
  return createPortal(<MobileMoreSheetPanel {...props} />, document.body);
};

export default MobileMoreSheet;
