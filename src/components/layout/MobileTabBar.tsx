import React, { Suspense, useEffect, useState } from 'react';
import { NavLink } from 'react-router';
import { Calendar, CheckSquare, LayoutDashboard, type LucideIcon } from 'lucide-react';
import { HabitIcon, OkrIcon } from '@/components/icons/cosmo-icons';
import { cn } from '@/lib/utils';
import { prefetchRoute } from '@/lib/route-prefetch';
import { usePendingRequestCount } from '@/modules/friends';
import { useTasks } from '@/modules/tasks';
import { useActiveOrganization } from '@/modules/organizations';
import { useOrgBadges } from '@/lib/hooks/use-org-notifications';
import MobileMoreSheet from './MobileMoreSheet';
import MobileCreateSheet from './MobileCreateSheet';
import { OPEN_MOBILE_MENU } from '@/components/mobile/HeaderLeading';
import { OPEN_MOBILE_CREATE } from '@/components/mobile/CreateButton';
import { publishMenuSignal, type MenuSignal } from '@/components/mobile/menu-signal.store';
import RollingNumber from '@/components/mobile/RollingNumber';
import { haptic } from '@/components/mobile/mobile-motion';
import { markViewTransition } from '@/lib/view-nav';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';
import { isDueToday } from '@/lib/deadline';
import { OrgTabBadge } from './SidebarSlot';

interface TabConfig {
  to?: string;
  /**
   * Clé de catalogue, pas du texte : `TABS` est une constante de module,
   * évaluée à l'import. Y appeler `t()` figerait la langue au premier
   * chargement du chunk.
   */
  labelKey: KeyOf<'common'>;
  /** Nom accessible, quand le libellé visible ne suffit pas (« Objectifs (OKR) »). */
  ariaLabelKey?: KeyOf<'common'>;
  /** Même icône que la barre latérale du bureau (`Layout.tsx`). */
  icon: LucideIcon;
  end?: boolean;
}

/** L'ordre d'Axel. Entreprise et Statistiques s'ouvrent depuis l'avatar. */
const TABS: TabConfig[] = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/tasks',     labelKey: 'nav.tasks',     icon: CheckSquare },
  { to: '/agenda',    labelKey: 'nav.agenda',    icon: Calendar },
  { to: '/habits',    labelKey: 'nav.habits',    icon: HabitIcon },
  { to: '/okr',       labelKey: 'nav.objectives', ariaLabelKey: 'nav.objectivesAria', icon: OkrIcon },
];

// `min-h-touch` sur toute la surface de l'onglet (et pas seulement sur le lien) :
// la zone tactile d'un onglet doit couvrir la hauteur entière de la barre.
// Libellé en `text-caption` (11px) — le `text-[10px]` d'avant passait sous le
// plancher lisible de l'échelle mobile.
// `min-w-0` (sur le `li` aussi) et un libellé qui passe à la ligne : C-97.
// À 200 % de police et 375 px, « Entreprise » mesurait 108 px dans une case de
// 75 : la largeur minimale d'un enfant flex est celle de son contenu, la
// barre sortait de 13 px à droite et le dernier onglet était coupé (racine en
// `overflow-x: hidden`, donc rien ne le signalait). Le libellé passe à la
// ligne plutôt que d'être tronqué (WCAG 1.4.4 interdit la perte de contenu) :
// césure là où le navigateur a le dictionnaire français (Chrome Android,
// Safari), coupure simple ailleurs. À taille normale, rien ne change.
const tabBaseClasses =
  'flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 min-h-touch text-caption font-medium transition-colors active:scale-95 transform-gpu';

/** Le logement de l'icône : même taille pour tous, seul son fond change. */
const TAB_ICON = 'relative flex h-8 w-14 max-w-full items-center justify-center rounded-full transition-colors duration-200';

const tabLabelClasses = 'leading-tight max-w-full text-center hyphens-auto [overflow-wrap:anywhere]';

/**
 * ── Maquette 84 : la barre dit QUOI, pas COMBIEN ──────────────────────────
 *
 * Deux niveaux de signal, et un seul par onglet :
 *
 * - **Nombre en rouge** — quelque chose T'ATTEND et ne se résoudra pas sans
 *   toi : une demande d'ami, ou sur « Entreprise » le nombre de « À décider »
 *   (`useApercuDecisions`, la même source que la barre latérale).
 *   Le nombre a un sens parce qu'on peut le faire tomber en agissant.
 * - **Point discret** — il y a du NOUVEAU, rien à trancher : une tâche qu'on
 *   t'a assignée, une notification d'équipe non lue. Le compte n'apprend rien
 *   de plus que l'existence, et le point s'éteint à l'ouverture de l'onglet.
 *
 * Ce qui a motivé la règle (mesuré) : « Accueil » portait un
 * « 2 » rouge et « Entreprise » un « 4 » rouge, en permanence, dans la couleur
 * de l'ERREUR, sans qu'aucun des deux ne dise ce qu'il comptait. Le rouge
 * devient un décor dès qu'il est toujours allumé, et il n'en reste plus pour
 * ce qui est réellement bloquant.
 *
 * ❌ Ne jamais mettre en rouge un compteur qui ne peut pas tomber par une
 * action de l'utilisateur dans cet onglet.
 */
const BADGE_POSITION = 'absolute -top-1 right-1.5';

/** Nombre en rouge — pour ce qui attend une décision (cf. maquette 84). */
const BlockingBadge: React.FC<{ count: number; label: string }> = ({ count, label }) => (
  <span
    aria-label={label}
    className={cn(
      BADGE_POSITION,
      'bg-red-600 text-white text-caption leading-none rounded-full min-w-4 h-4 px-1 flex items-center justify-center',
    )}
  >
    {count}
  </span>
);

/** Pose sur l'avatar des en-têtes ce qui attend dans l'espace entreprise. */
const PublishMenuSignal: React.FC<MenuSignal> = ({ decisions, news }) => {
  useEffect(() => { publishMenuSignal({ decisions, news }); }, [decisions, news]);
  useEffect(() => () => publishMenuSignal(), []);
  return null;
};

const MobileTabBar: React.FC = () => {
  const { t, tp } = useT('common');
  const [moreOpen, setMoreOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  // Menu (avatar) et création (« + ») se demandent depuis l'en-tête de chaque page.
  useEffect(() => {
    const openMenu = () => setMoreOpen(true);
    const openCreate = () => setCreateOpen(true);
    window.addEventListener(OPEN_MOBILE_MENU, openMenu);
    window.addEventListener(OPEN_MOBILE_CREATE, openCreate);
    return () => {
      window.removeEventListener(OPEN_MOBILE_MENU, openMenu);
      window.removeEventListener(OPEN_MOBILE_CREATE, openCreate);
    };
  }, []);
  const pendingRequestCount = usePendingRequestCount();
  // Badge neutre « tâches restantes aujourd'hui » sur l'onglet Tâches (#49).
  const { data: allTasks = [] } = useTasks();
  const { activeOrg } = useActiveOrganization();
  // Sans décision en attente, le nouveau (`projects` : assignations,
  // notifications non lues) se signale par un point.
  const orgBadges = useOrgBadges();
  const tasksDueTodayCount = allTasks.filter(
    (t) => !t.completed && isDueToday(t.deadline)
  ).length;

  return (
    <>
      <nav
        aria-label={t('nav.mobileNavLabel')}
        data-mobile-tabbar
        // La matière de la feuille, OPAQUE : à travers une barre translucide,
        // les aplats de couleur (394, 397) viendraient teinter les libellés.
        className="fixed bottom-0 inset-x-0 z-40 bg-[rgb(var(--sheet,var(--color-background)))] border-t-[0.5px] border-[rgb(var(--color-border))] pb-safe"
        // `translateZ(0)` + `will-change` : force son propre calque de
        // composition. Aucun ancêtre à transform n'a été trouvé dans
        // Layout.tsx/index.css (la barre est déjà `position: fixed` correcte
        // en théorie) — ceci est le correctif standard contre le bug WebKit
        // connu où un `position: fixed` "glisse" brièvement pendant le
        // scroll/momentum sur iOS Safari, faute de calque dédié.
        style={{
          transform: 'translateZ(0)',
          willChange: 'transform',
        }}
      >
        <ul className="flex items-stretch h-16">
          {TABS.map(({ to, labelKey, ariaLabelKey, icon: Icon, end }) => (
            <li key={to} className="flex-1 flex min-w-0">
              <NavLink
                to={to!}
                end={end}
                aria-label={ariaLabelKey ? t(ariaLabelKey) : undefined}
                // `pointerdown` se declenche des la pose du doigt, ~100 ms avant
                // que le tap ne se termine : le chunk de la page a une longueur
                // d'avance. Sans ca, le comportement startTransition de React
                // Router (defaut depuis la v7) fige visuellement la tab bar
                // pendant le telechargement : l'onglet actif ne bouge qu'une
                // fois le chunk arrive, car `useLocation` est mis a jour dans
                // la transition.
                onPointerDown={() => prefetchRoute(to!)}
                // Point 16 : entre onglets, un fondu court (on change de pile,
                // on ne s'y enfonce pas). Sans API ou hors mobile : rien.
                viewTransition
                onClick={() => { markViewTransition('fade'); haptic(8); }}
                className={({ isActive }) =>
                  cn(
                    tabBaseClasses,
                    // L'onglet actif : une pastille à la couleur du module, la
                    // même que l'écran qu'il ouvre, et son libellé en plein.
                    isActive
                      ? 'text-[rgb(var(--color-text-primary))]'
                      : 'text-[rgb(var(--color-text-muted))]'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={cn(TAB_ICON, isActive && 'bg-[rgb(var(--tone-nav,var(--color-text-primary)))] text-[rgb(var(--tone-nav-on,var(--color-background)))]')}>
                      <Icon size={22} strokeWidth={isActive ? 2.2 : 1.9} aria-hidden="true" />
                      {/* Accueil — une demande d'ami attend une réponse. */}
                      {end && pendingRequestCount > 0 && (
                        <BlockingBadge
                          count={pendingRequestCount}
                          label={tp('nav.badge.pendingRequest', pendingRequestCount)}
                        />
                      )}
                      {to === '/tasks' && tasksDueTodayCount > 0 && (
                        <span
                          aria-label={tp('nav.badge.taskDueToday', tasksDueTodayCount)}
                          className="absolute -top-1 right-1.5 bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-secondary))] border border-[rgb(var(--color-border))] text-caption leading-none rounded-full min-w-4 h-4 px-1 flex items-center justify-center"
                        >
                          <RollingNumber value={tasksDueTodayCount} />
                        </span>
                      )}
                    </span>
                    <span className={tabLabelClasses}>{t(labelKey)}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}

        </ul>
      </nav>

      {activeOrg && (
        <Suspense fallback={null}>
          <OrgTabBadge
            orgId={activeOrg.id}
            render={(count) => <PublishMenuSignal decisions={count} news={orgBadges.projects > 0} />}
          />
        </Suspense>
      )}
      <MobileCreateSheet open={createOpen} onClose={() => setCreateOpen(false)} />
      <MobileMoreSheet open={moreOpen} onOpenChange={setMoreOpen} />
    </>
  );
};

export default MobileTabBar;
