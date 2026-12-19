import { useState } from 'react';
import { useAnimationControls, useReducedMotion } from 'framer-motion';
import type { AccountType } from '@/modules/auth/AuthContext';

/** Délai de la coche de réussite avant la redirection. */
const SUCCESS_HOLD_MS = 380;

/**
 * Micro-animations du formulaire d'auth : secousse du champ mot de passe sur un
 * refus, coche avant la redirection. Sous mouvement réduit, ni transform ni délai.
 */
export function useAuthFeedback(onSuccess: (accountType?: AccountType) => void) {
  const reduceMotion = useReducedMotion() ?? false;
  const passwordShake = useAnimationControls();
  const [succeeded, setSucceeded] = useState(false);

  const finishWithSuccess = (accountType?: AccountType) => {
    if (reduceMotion) {
      onSuccess(accountType);
      return;
    }
    setSucceeded(true);
    setTimeout(() => onSuccess(accountType), SUCCESS_HOLD_MS);
  };

  const shakePassword = () => {
    if (reduceMotion) return;
    void passwordShake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.4 } });
  };

  return { reduceMotion, passwordShake, succeeded, finishWithSuccess, shakePassword };
}
