// Constantes de mouvement partagées du design system mobile.
//
// Avant : chaque bottom-sheet, chip et carte redéfinissait sa propre courbe.
// Résultat, deux surfaces qui s'ouvrent différemment dans la même app — ce que
// l'œil lit immédiatement comme « pas fini ». Une app native n'a qu'une poignée
// de courbes, réutilisées partout.
import { useEffect, type PointerEvent as ReactPointerEvent } from 'react';
import { useDragControls, useReducedMotion, type Transition, type Variants } from 'framer-motion';

/**
 * Ouverture/fermeture de feuille (bottom-sheet). Valeurs identiques à celles
 * déjà en place dans les modals — cf. docs/MOBILE.md § Modals.
 * Ne pas les changer sans revoir TOUS les sheets d'un coup.
 */
export const SHEET_SPRING: Transition = {
  type: 'spring',
  damping: 28,
  stiffness: 280,
};

/** Apparition/disparition d'un élément dans une liste. Court, discret. */
export const ITEM_TRANSITION: Transition = {
  type: 'spring',
  damping: 30,
  stiffness: 400,
  mass: 0.6,
};

/** Changement d'état d'un contrôle (onglet actif, chip sélectionnée). */
export const CONTROL_TRANSITION: Transition = {
  type: 'spring',
  damping: 32,
  stiffness: 500,
  mass: 0.5,
};

/** Fondu simple — quand un ressort serait du bruit (voiles, backdrops). */
export const FADE_TRANSITION: Transition = { duration: 0.18, ease: [0.32, 0.72, 0, 1] };

/**
 * Retour haptique léger. Android : `navigator.vibrate`. iPhone : Safari
 * n'implémente pas l'API ; depuis iOS 18, basculer un `<input switch>`
 * produit le « tic » du système, d'où l'interrupteur caché ci-dessous.
 * ⚠️ Il ne vibre que dans un geste de l'utilisateur (tap, fin de glissé) :
 * appelé depuis un minuteur, il ne fait rien. Le geste doit rester
 * compréhensible SANS vibration, jamais l'inverse.
 */
let iosSwitch: HTMLLabelElement | null = null;

function isAppleTouch(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function haptic(durationMs = 15): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
      return;
    }
    if (!isAppleTouch() || typeof document === 'undefined') return;
    if (!iosSwitch) {
      const label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.display = 'none';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.tabIndex = -1;
      label.appendChild(input);
      document.body.appendChild(label);
      iosSwitch = label;
    }
    iosSwitch.click();
  } catch {
    /* API absente ou bloquée par la politique de permissions */
  }
}

/**
 * Fait reculer l'écran de l'app pendant qu'une feuille est ouverte (point 12,
 * fenêtres en carte d'iOS). Compteur partagé : deux feuilles empilées ne
 * relâchent l'écran qu'à la fermeture de la dernière. L'effet lui-même est en
 * CSS (`html[data-sheet-open] [data-mobile-shell]`, index.css), sous 768 px.
 *
 * ⚠️ Réservé aux feuilles rendues par PORTAIL dans <body> : une feuille rendue
 * dans la coque (`data-mobile-shell`) reculerait avec elle.
 */
let openSheets = 0;
export function useRecedeWhileOpen(open: boolean): void {
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    openSheets += 1;
    document.documentElement.setAttribute('data-sheet-open', '');
    return () => {
      openSheets = Math.max(0, openSheets - 1);
      if (openSheets === 0) document.documentElement.removeAttribute('data-sheet-open');
    };
  }, [open]);
}

/**
 * `true` si l'utilisateur a demandé à réduire les animations.
 *
 * Windows expose ce réglage globalement : ne jamais conclure « l'animation ne
 * marche pas » sans l'avoir vérifié (cf. mémoire projet).
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Variantes d'entrée/sortie d'une feuille, SÛRES sous `prefers-reduced-motion`.
 *
 * ⚠️ CE N'EST PAS UNE PRÉFÉRENCE DE STYLE — c'est un correctif de bug.
 *
 * `App.tsx` monte `<MotionConfig reducedMotion="user">`. Chez un utilisateur en
 * mouvement réduit, Framer NE JOUE PAS les animations de transform et la valeur
 * `initial` RESTE APPLIQUÉE. Un `initial={{ y: '100%' }} animate={{ y: 0 }}` sur
 * une feuille `fixed bottom-0` la laisse donc à 100 % sous l'écran, pour
 * toujours.
 *
 * MESURÉ dans le navigateur, `prefers-reduced-motion: reduce`
 * actif, viewport 375×812, mode démo : `MobileMoreSheet` (« Plus d'options »)
 * s'ouvrait à `transform: matrix(1, 0, 0, 1, 0, 510)`, soit `top: 812` pour un
 * viewport de 812 — **hauteur visible : 0 px**. Le voile s'affichait, la feuille
 * non. Or c'est le SEUL accès mobile à OKR, Statistiques, Paramètres et à la
 * déconnexion : la navigation mobile était sans issue pour ces utilisateurs.
 *
 * La règle (CLAUDE.md § Animations) : la position finale vient du CSS,
 * l'animation ne porte que sur l'opacité. Ce helper l'applique une fois pour
 * toutes, au lieu de la faire retenir à chaque feuille.
 *
 * Usage :
 *   const sheet = useSheetMotion();
 *   <motion.div {...sheet} className="fixed bottom-0 …" />
 */
export function useSheetMotion() {
  const reduce = useReducedMotion();
  if (reduce) {
    // Aucune clé de transform : rien ne peut rester coincé sur `initial`.
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: FADE_TRANSITION,
    } as const;
  }
  return {
    initial: { y: '100%' as const, opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: '100%' as const, opacity: 0 },
    transition: SHEET_SPRING,
  } as const;
}

/**
 * Variantes « conteneur + items » d'une apparition en cascade, SÛRES sous
 * `prefers-reduced-motion`.
 *
 * Même bug que `useSheetMotion`, en moins visible et donc en plus durable :
 * avec `staggerChildren`, les enfants restent sur leur variante `hidden`
 * lorsque la clé animée est un transform. MESURÉ sur
 * `/dashboard` en mouvement réduit : **dix blocs figés à
 * `transform: matrix(1, 0, 0, 1, 0, 20)`**, soit 20 px trop bas, définitivement.
 *
 * 20 px ne casse pas la page — c'est justement pour ça que ça n'a jamais été
 * vu. Mais c'est le MÊME défaut que celui qui rendait `MobileMoreSheet`
 * totalement inaccessible : la position d'arrivée dépendait d'une animation de
 * transform.
 *
 * Sous mouvement réduit, on ne garde que l'opacité et on retire la cascade
 * (une cascade est du mouvement, même sans transform).
 */
export function useRevealVariants(offset = 20): { container: Variants; item: Variants } {
  const reduce = useReducedMotion();

  if (reduce) {
    return {
      container: { hidden: { opacity: 0 }, visible: { opacity: 1 } },
      // Aucune clé de transform : rien ne peut rester coincé sur `hidden`.
      item: { hidden: { opacity: 0 }, visible: { opacity: 1 } },
    };
  }

  return {
    container: {
      hidden: { opacity: 0 },
      visible: { opacity: 1, transition: { staggerChildren: 0.1, delayChildren: 0.1 } },
    },
    item: {
      hidden: { opacity: 0, y: offset },
      visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 100 } },
    },
  };
}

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
