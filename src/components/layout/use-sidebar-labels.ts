import { useEffect, useState } from 'react';
import { useIsDemo } from '@/lib/app-mode.store';
import { readJson, safeSetItem } from '@/lib/safe-json';

/**
 * Libellés de la barre latérale, affichés d'emblée en démo. Clé à part : le choix
 * fait en démo ne déborde pas sur le compte réel, ni l'inverse.
 */
export function useSidebarLabels() {
  const isDemo = useIsDemo();
  const key = isDemo ? 'cosmo_demo_sidebar_labels' : 'sidebar-labels';
  // Lu en phase de rendu, sous toutes les pages protégées : une valeur illisible ou un
  // stockage refusé ne doit rien lever (audit A-7, règle B14), ici comme dans l'effet.
  const [showLabels, setShowLabels] = useState(() => readJson<boolean>(key) ?? isDemo);
  useEffect(() => {
    safeSetItem(key, JSON.stringify(showLabels));
  }, [key, showLabels]);
  return [showLabels, setShowLabels] as const;
}
