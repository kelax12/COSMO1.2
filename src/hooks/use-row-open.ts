// Ouvrir la fiche au clic N'IMPORTE OÙ sur une ligne de tableau, sauf sur un
// contrôle. Les cellules n'ont donc pas à arrêter le clic : leur espace vide
// ouvre, leur bouton agit.
import { useRef, type MouseEvent, type PointerEvent } from 'react';

const CONTROL = 'button, a, input, textarea, select, label, [role="button"], [contenteditable="true"]';
/** Une pop-up ou un champ ouvert : le clic qui le referme ne doit rien ouvrir d'autre. */
const OPEN_LAYER = '[data-radix-popper-content-wrapper]';

export function useRowOpen(open: () => void) {
  const dismissing = useRef(false);
  return {
    onPointerDownCapture: (e: PointerEvent<HTMLElement>) => {
      const active = document.activeElement;
      dismissing.current =
        (active instanceof HTMLInputElement && e.currentTarget.closest('table')?.contains(active) === true && active !== e.target)
        || document.querySelector(OPEN_LAYER) !== null;
    },
    onClick: (e: MouseEvent<HTMLElement>) => {
      const wasDismissing = dismissing.current;
      dismissing.current = false;
      const target = e.target as HTMLElement;
      // Une surface rendue en portail remonte ici par React sans être dans la ligne.
      if (wasDismissing || !e.currentTarget.contains(target) || target.closest(CONTROL)) return;
      open();
    },
  };
}
