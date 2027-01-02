// Une carte flottante (cookies, pont démo) posée par-dessus une fenêtre Radix :
// Radix coupe les clics hors de la fenêtre (`pointer-events: none` sur <body>) et
// se ferme sur tout appui extérieur. `OVER_DIALOG_CLASS` rend la carte cliquable ;
// ces deux gestes arrêtent l'appui avant `document` et laissent le focus en place.
import type { MouseEvent, PointerEvent } from 'react';

export const OVER_DIALOG_CLASS = 'pointer-events-auto';

export const overDialogProps = {
  onPointerDown: (e: PointerEvent) => e.stopPropagation(),
  onMouseDown: (e: MouseEvent) => e.preventDefault(),
};
