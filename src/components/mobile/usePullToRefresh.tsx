import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router';
import { ArrowDown } from 'lucide-react';
import { translator } from '@/i18n/useT';
import { cn } from '@/lib/utils';
import { haptic } from './mobile-motion';

/**
 * Le `<main>` mobile du Layout : sa ref, le tirer-pour-rafraîchir (point 11,
 * pas sur l'agenda, dont le seul défilement est celui, interne, de
 * FullCalendar).
 */
export function useMobileMain(isMobile: boolean) {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const pullIndicator = usePullToRefresh(mainRef, isMobile && pathname !== '/agenda');
  return { mainRef, pullIndicator };
}

/** Course (px, après résistance) au-delà de laquelle relâcher rafraîchit. */
const TRIGGER = 72;
/** Course maximale affichée. */
const MAX = 120;
/** Durée minimale du chargement : un éclair de 50 ms se lit comme un raté. */
const MIN_SPIN_MS = 650;

/**
 * Tirer pour rafraîchir (point 11 du design mobile).
 *
 * Inspiration : le geste inventé par Loren Brichter dans Tweetie, repris par
 * Twitter puis par quasiment toutes les apps mobiles : on tire la liste vers
 * le bas depuis le haut, une flèche apparaît, se retourne au seuil, et le
 * relâcher recharge.
 *
 * Ici, recharger = relancer les requêtes React Query ACTIVES (celles de la
 * page affichée) : même chemin en mode démo et en mode Supabase.
 *
 * Branché sur le `<main>` mobile (le conteneur qui défile, cf. Layout.tsx).
 * Ne s'arme que si ce conteneur est tout en haut : on ne vole jamais un
 * défilement vers le haut au milieu d'une liste.
 */
export function usePullToRefresh(
  scrollerRef: React.RefObject<HTMLElement | null>,
  enabled: boolean,
): React.ReactNode {
  const queryClient = useQueryClient();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const startX = useRef(0);
  /** Le geste est reconnu vertical : il ne change plus de main jusqu'au relâcher. */
  const vertical = useRef(false);
  const pullRef = useRef(0);
  const armedRef = useRef(false);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || !enabled) return;

    const setDistance = (d: number) => {
      pullRef.current = d;
      setPull(d);
      el.style.transform = d > 0 ? `translateY(${d}px)` : '';
    };

    const onStart = (e: TouchEvent) => {
      if (refreshing || el.scrollTop > 0 || e.touches.length !== 1) {
        startY.current = null;
        return;
      }
      startY.current = e.touches[0].clientY;
      startX.current = e.touches[0].clientX;
      vertical.current = false;
      el.style.transition = '';
    };
    const onMove = (e: TouchEvent) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      // 🔴 Un glissé de côté (rangée de pastilles) appartient à la rangée : le
      // `preventDefault` ci-dessous la figerait dès que le doigt descend d'un pixel.
      if (!vertical.current) {
        const dx = Math.abs(e.touches[0].clientX - startX.current);
        if (dx === 0 && dy === 0) return;
        if (dx * 2 > Math.abs(dy)) {
          startY.current = null;
          return;
        }
        vertical.current = true;
      }
      if (dy <= 0 || el.scrollTop > 0) {
        if (pullRef.current) setDistance(0);
        return;
      }
      // Résistance : la course ralentit à mesure qu'on tire, comme un
      // élastique, et plafonne à MAX.
      const d = Math.min(MAX, dy * 0.5);
      if (e.cancelable) e.preventDefault();
      if (!armedRef.current && d >= TRIGGER) armedRef.current = true;
      else if (armedRef.current && d < TRIGGER) armedRef.current = false;
      setDistance(d);
    };
    const onEnd = () => {
      if (startY.current === null) return;
      startY.current = null;
      el.style.transition = 'transform 320ms cubic-bezier(0.32, 0.72, 0, 1)';
      if (armedRef.current) {
        armedRef.current = false;
        haptic(12);
        setRefreshing(true);
        setDistance(TRIGGER * 0.75);
        const started = Date.now();
        void queryClient.refetchQueries({ type: 'active' }).finally(() => {
          const wait = Math.max(0, MIN_SPIN_MS - (Date.now() - started));
          window.setTimeout(() => {
            setRefreshing(false);
            setDistance(0);
          }, wait);
        });
      } else {
        setDistance(0);
      }
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    // Non passif : sans `preventDefault`, iOS fait rebondir la liste en même
    // temps qu'on tire l'indicateur.
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd, { passive: true });
    el.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
      el.style.transform = '';
      el.style.transition = '';
    };
  }, [scrollerRef, enabled, refreshing, queryClient]);

  if (!enabled || (pull <= 0 && !refreshing)) return null;

  const progress = Math.min(1, pull / TRIGGER);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-30 flex justify-center"
      style={{ top: `calc(env(safe-area-inset-top) + ${Math.max(8, pull / 2 - 18)}px)` }}
    >
      <span
        className="flex size-9 items-center justify-center rounded-full bg-[rgb(var(--color-elevated))] text-[rgb(var(--color-text-secondary))] border-[0.5px] border-[rgb(var(--color-border))]"
        style={{ opacity: refreshing ? 1 : progress }}
      >
        {refreshing ? (
          <span
            className="size-4 rounded-full border-2 border-current border-t-transparent animate-spin"
            role="status"
            aria-label={translator('common').t('actions.refreshing')}
          />
        ) : (
          <ArrowDown
            size={18}
            aria-hidden="true"
            className={cn('transition-transform duration-200', progress >= 1 && 'rotate-180')}
          />
        )}
      </span>
    </div>
  );
}
