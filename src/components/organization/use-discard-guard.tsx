import { useState } from 'react';
import ConfirmDiscardDialog from '@/components/ConfirmDiscardDialog';

/**
 * Croix, voile et Échap demandent avant de perdre une saisie ; « Annuler » et
 * l'enregistrement ferment sans question. À rendre en FRÈRE du voile.
 */
export function useDiscardGuard(dirty: boolean, onClose: () => void) {
  const [asking, setAsking] = useState(false);
  return {
    requestClose: () => { if (dirty) setAsking(true); else onClose(); },
    discardDialog: <ConfirmDiscardDialog isOpen={asking} onCancel={() => setAsking(false)} onConfirm={onClose} aboveSheet />,
  };
}
