// Virtualisation d'une liste posée dans la page : suit le conteneur qui défile
// VRAIMENT. Dans l'app c'est le `<main>` de `Layout`, jamais la fenêtre : un
// `useWindowVirtualizer` y reste à 0, ne monte que le premier écran, et son
// espaceur bas laisse un grand vide à la place des lignes suivantes.
import { useLayoutEffect, useState, type RefObject } from 'react';
import { useVirtualizer, useWindowVirtualizer } from '@tanstack/react-virtual';

/** Le plus proche ancêtre qui défile en hauteur ; `null` : la fenêtre. */
export const scrollParentOf = (el: HTMLElement): HTMLElement | null => {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return null;
};

interface ScrollVirtualizerOptions {
  /** L'élément qui porte la liste : sa position dans le défileur est la marge de départ. */
  ref: RefObject<HTMLElement | null>;
  count: number;
  estimateSize: (index: number) => number;
  getItemKey: (index: number) => string | number;
  overscan?: number;
}

export function useScrollVirtualizer({ ref, ...options }: ScrollVirtualizerOptions) {
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const [scrollMargin, setScrollMargin] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const parent = scrollParentOf(el);
    setScroller(parent);
    const sync = () => {
      const top = el.getBoundingClientRect().top
        + (parent ? parent.scrollTop - parent.getBoundingClientRect().top : window.scrollY);
      setScrollMargin((prev) => (Math.abs(top - prev) > 1 ? top : prev));
    };
    sync();
    // Ce qui est AU-DESSUS de la liste (filtres, bandeaux) change de hauteur sans
    // la re-rendre : on écoute les blocs qui la contiennent, jusqu'au défileur.
    const ro = new ResizeObserver(sync);
    for (let node = el.parentElement; node && node !== parent; node = node.parentElement) ro.observe(node);
    return () => ro.disconnect();
  }, [ref, options.count]);

  const inPage = useWindowVirtualizer({ ...options, scrollMargin, enabled: !scroller });
  const inScroller = useVirtualizer({ ...options, scrollMargin, enabled: !!scroller, getScrollElement: () => scroller });
  const active = scroller ? inScroller : inPage;

  const items = active.getVirtualItems();
  const last = items[items.length - 1];
  return {
    items,
    measureElement: active.measureElement,
    /** Hauteur des lignes non montées, avant et après. */
    padTop: items.length ? Math.max(0, items[0].start - scrollMargin) : 0,
    padBottom: last && last.index < options.count - 1
      ? Math.max(0, active.getTotalSize() - (last.end - scrollMargin))
      : 0,
  };
}
