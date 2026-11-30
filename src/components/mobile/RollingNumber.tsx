import React, { useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/lib/hooks/use-mobile';

interface RollingNumberProps {
  value: number;
  className?: string;
}

/**
 * Nombre dont les chiffres roulent quand la valeur change.
 *
 * Inspiration : la transition `contentTransition(.numericText())` de SwiftUI
 * (iOS 17), celle des compteurs des apps Apple : seul le chiffre qui change
 * glisse, vers le haut quand la valeur monte, vers le bas quand elle baisse.
 *
 * Chiffres tabulaires : la largeur ne saute pas d'un chiffre à l'autre.
 * Sous mouvement réduit, la valeur change sans animation. Le texte lu par les
 * lecteurs d'écran est la valeur entière (les colonnes sont `aria-hidden`).
 */
const RollingNumber: React.FC<RollingNumberProps> = ({ value, className }) => {
  const reduce = useReducedMotion();
  // Mobile seulement : le desktop garde son rendu d'origine, au pixel près.
  const isMobile = useIsMobile();
  const prev = useRef(value);
  const direction = value >= prev.current ? 1 : -1;
  prev.current = value;
  const text = String(value);

  if (reduce || !isMobile) return <span className={cn('tabular-nums', className)}>{text}</span>;

  return (
    <span className={cn('relative inline-flex tabular-nums', className)}>
      <span className="sr-only">{text}</span>
      {text.split('').map((char, i) => (
        // Clé par RANG depuis la droite : les unités restent les unités quand
        // on passe de 9 à 10, seul le chiffre qui change roule.
        <span
          key={text.length - i}
          aria-hidden="true"
          className="relative inline-block overflow-hidden"
          style={{ height: '1.2em', lineHeight: '1.2em' }}
        >
          <AnimatePresence initial={false} mode="popLayout" custom={direction}>
            <motion.span
              key={char}
              custom={direction}
              className="inline-block"
              variants={{
                enter: (d: number) => ({ y: d > 0 ? '100%' : '-100%', opacity: 0 }),
                center: { y: 0, opacity: 1 },
                exit: (d: number) => ({ y: d > 0 ? '-100%' : '100%', opacity: 0 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: 'spring', damping: 26, stiffness: 340 }}
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
};

export default RollingNumber;
