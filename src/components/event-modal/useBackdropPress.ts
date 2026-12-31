import { useRef, type PointerEvent } from 'react';

/**
 * Le voile ferme seulement si le toucher a COMMENCÉ sur lui.
 * 🔴 Le doigt qui tenait un créneau de l'agenda se lève au-dessus de la fiche
 * qu'il vient d'ouvrir : son clic la refermait aussitôt.
 */
export function useBackdropPress(close: () => void) {
  const pressed = useRef(false);
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { pressed.current = e.target === e.currentTarget; },
    onClick: () => { if (pressed.current) close(); },
  };
}
