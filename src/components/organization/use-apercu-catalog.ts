import { useMemo } from 'react';
import { useIsDemo } from '@/lib/app-mode.store';
import { useT } from '@/i18n/useT';
import { DEMO_HIDDEN_WIDGETS, WIDGET_DEFS, type WidgetId } from './apercu-widgets';
import type { WidgetCatalog } from './widget-catalog';

/**
 * Catalogue de l'Aperçu entreprise. En démo : sans les widgets retirés
 * (`DEMO_HIDDEN_WIDGETS`) ; la grille en filtre aussi la disposition et les
 * modèles. Hors démo, `undefined` : la grille prend son catalogue complet.
 */
export function useApercuCatalog(): WidgetCatalog<WidgetId> | undefined {
  const { t } = useT('orgAdmin');
  const isDemo = useIsDemo();
  return useMemo(() => (isDemo ? {
    defs: WIDGET_DEFS.filter((d) => !DEMO_HIDDEN_WIDGETS.has(d.id)),
    name: (id: WidgetId) => t(`apercu.widgets.names.${id}`),
    desc: (id: WidgetId) => t(`apercu.widgets.desc.${id}`),
  } : undefined), [isDemo, t]);
}
