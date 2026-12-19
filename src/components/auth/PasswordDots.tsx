import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const MAX_DOTS = 32;

/** Un point qui « pop » par caractère tapé : retour visuel du masque du mot de passe. */
const PasswordDots: React.FC<{ length: number; reduceMotion: boolean }> = ({ length, reduceMotion }) => {
  if (length === 0) return null;
  // Sous mouvement réduit, aucun transform : un `initial` de transform resterait appliqué.
  const motionProps = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, scale: 0, y: 6 },
        animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: 0 },
        transition: { type: 'spring' as const, stiffness: 600, damping: 18 },
      };
  return (
    <div className="mt-2 flex h-2 items-center gap-1.5 overflow-hidden" aria-hidden="true" data-testid="auth-password-dots">
      <AnimatePresence initial={false}>
        {Array.from({ length: Math.min(length, MAX_DOTS) }, (_, i) => (
          <motion.span key={i} className="h-2 w-2 shrink-0 rounded-full bg-[rgb(var(--auth-ring,var(--color-accent)))]" {...motionProps} />
        ))}
      </AnimatePresence>
    </div>
  );
};

export default PasswordDots;
