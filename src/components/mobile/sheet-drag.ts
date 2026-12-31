// À part de `mobile-motion.ts`, qui est dans le chemin critique : aucune page publique ne tire de feuille.
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useDragControls } from 'framer-motion';
import { haptic } from './mobile-motion';

/** Le doigt tire-t-il la feuille ? Non s'il part d'un champ, d'une liste qui défile, ou d'une fenêtre ouverte par-dessus. */
function dragsSheet(target: Element, sheet: HTMLElement): boolean {
  // Un portail remonte ses évènements React : la cible peut être hors de la feuille.
  if (!sheet.contains(target) || target.closest('input, textarea, select, [contenteditable="true"]')) return false;
  for (let el: Element | null = target; el && el !== sheet; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return false;
  }
  return true;
}

/**
 * Geste « glisser vers le bas pour fermer » d'une feuille.
 *
 * POURQUOI CE HELPER. L'audit mobile a compté ONZE feuilles
 * réimplémentées à la main contre deux qui utilisent la primitive `BottomSheet`
 * — et surtout : **cinq affichaient une poignée de glissement qui ne faisait
 * rien**. Une affordance qui promet un geste inexistant est moins bonne que pas
 * d'affordance du tout : l'utilisateur tire, rien ne bouge, et il en conclut que
 * l'app est cassée.
 *
 * Les valeurs sont celles de `BottomSheet` (80 px de course OU 500 px/s de
 * vélocité), pour que toutes les feuilles se ferment au même geste.
 *
 * 🔴 Parti d'une liste qui défile, le geste appartient à la liste : remonter vite
 * dans la boîte de réception la fermait (retour d'Axel). La tête ferme toujours.
 *
 * Usage :
 *   const drag = useSheetDrag(onClose);
 *   <motion.div {...drag} className="…">  // + une poignée visible
 */
export function useSheetDrag(onClose: () => void) {
  const dragControls = useDragControls();
  return {
    drag: 'y' as const,
    dragListener: false,
    dragControls,
    // index.css : le doigt posé hors d'une liste tire la feuille, pas la page.
    'data-sheet-drag': '',
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (dragsSheet(e.target as Element, e.currentTarget)) dragControls.start(e);
    },
    dragConstraints: { top: 0, bottom: 0 },
    dragElastic: { top: 0, bottom: 0.4 },
    onDragEnd: (_: unknown, info: { offset: { y: number }; velocity: { y: number } }) => {
      if (info.offset.y > 80 || info.velocity.y > 500) {
        haptic(10);
        onClose();
      }
    },
  };
}
