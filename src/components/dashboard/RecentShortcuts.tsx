import React, { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { BarChart2, Building2, Calendar, CheckSquare, Settings, type LucideIcon } from 'lucide-react';
import { HabitIcon, OkrIcon } from '@/components/icons/cosmo-icons';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';
import { readRecentPages, type ShortcutRoute } from '@/lib/recent-pages';
import { prefetchRoute } from '@/lib/route-prefetch';
import { navigateWithTransition } from '@/lib/view-nav';
import { useActiveOrganization } from '@/modules/organizations';

const ROUTES: Record<ShortcutRoute, { icon: LucideIcon; labelKey: KeyOf<'common'> }> = {
  '/tasks': { icon: CheckSquare, labelKey: 'nav.tasks' },
  '/agenda': { icon: Calendar, labelKey: 'nav.agenda' },
  '/habits': { icon: HabitIcon, labelKey: 'nav.habits' },
  '/okr': { icon: OkrIcon, labelKey: 'nav.objectives' },
  '/statistics': { icon: BarChart2, labelKey: 'nav.statistics' },
  '/settings': { icon: Settings, labelKey: 'nav.settings' },
  '/entreprise': { icon: Building2, labelKey: 'nav.enterprise' },
};

/** Ordre de complément quand l'historique ne remplit pas la grille. */
const DEFAULTS: ShortcutRoute[] = ['/tasks', '/okr', '/habits', '/statistics', '/agenda', '/settings'];
const COUNT = 6;

/**
 * Grille de raccourcis récents, accueil mobile (point 8 du design mobile).
 *
 * Inspiration : l'accueil mobile de Spotify, une grille de vignettes récentes
 * sur deux colonnes, chacune avec son visuel carré collé à gauche et son nom,
 * un tap pour y retourner.
 *
 * La salutation de Spotify n'est PAS reprise : l'accueil mobile a retiré la
 * sienne (maquette 02) au profit de la date, gardée en titre.
 *
 * Vignettes neutres (maquette 94 : une couleur qui ne classe rien est du
 * bruit) ; l'icône dit la page.
 */
const RecentShortcuts: React.FC = () => {
  const { t } = useT('common');
  const { t: tDash } = useT('dashboard');
  const navigate = useNavigate();
  const { activeOrg } = useActiveOrganization();

  const items = useMemo(() => {
    const allowed = (p: ShortcutRoute) => p !== '/entreprise' || !!activeOrg;
    const recent = readRecentPages().filter(allowed);
    const filled = [...recent, ...DEFAULTS.filter((p) => !recent.includes(p) && allowed(p))];
    return filled.slice(0, COUNT);
  }, [activeOrg]);

  return (
    <nav aria-label={tDash('sections.shortcuts')} className="md:hidden">
      <ul className="grid grid-cols-2 gap-2">
        {items.map((to) => {
          const { icon: Icon, labelKey } = ROUTES[to];
          return (
            <li key={to}>
              <button
                type="button"
                data-press="soft"
                onPointerDown={() => prefetchRoute(to)}
                onClick={() => navigateWithTransition(navigate, to, 'push')}
                className="flex h-14 w-full items-center gap-3 overflow-hidden rounded-row bg-[rgb(var(--color-surface))] pr-3 text-left active:bg-[rgb(var(--color-hover))] transition-colors"
              >
                <span className="flex h-full aspect-square shrink-0 items-center justify-center bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-secondary))]">
                  <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 truncate text-label font-semibold text-[rgb(var(--color-text-primary))]">
                  {t(labelKey)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default RecentShortcuts;
