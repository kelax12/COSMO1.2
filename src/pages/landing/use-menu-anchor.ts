import { useRef } from 'react';

/**
 * Ancre suivie depuis le menu burger.
 *
 * Le menu est dans le flux : en se repliant, il remonte la section visée de
 * toute sa hauteur (environ 480 px à 390 px de large). On recale l'arrivée une
 * fois le repli terminé (`onExitComplete`).
 */
export function useMenuAnchor(closeMenu: () => void, reduceMotion: boolean) {
  const pending = useRef(false);
  return {
    followAnchor: () => {
      pending.current = true;
      closeMenu();
    },
    onMenuClosed: () => {
      if (!pending.current) return;
      pending.current = false;
      document
        .getElementById(window.location.hash.slice(1))
        ?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    },
  };
}
