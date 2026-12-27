// src/components/org-guide/GuideBubble.tsx
import type { CursorPoint } from './GuideCursor';

/** Hauteur d'une bulle de quatre lignes, et bas d'écran pris par la barre de contrôle. */
const BUBBLE_H = 120;
const BAR_H = 92;

/** Sous le curseur ; trop bas, au-dessus : jamais sous la barre de contrôle. */
const bubbleTop = (y: number): number => {
  const lowest = window.innerHeight - BAR_H - BUBBLE_H;
  return Math.max(8, y + 16 <= lowest ? y + 16 : Math.min(lowest, y - BUBBLE_H - 8));
};

/** Bulle collée au curseur, annoncée aux lecteurs d'écran par la région live de l'hôte. */
export function GuideBubble({ text, at, counter }: { text: string; at: CursorPoint | null; counter?: string }) {
  const style = at
    ? { left: Math.max(8, Math.min(at.x + 30, window.innerWidth - 260)), top: bubbleTop(at.y) }
    : { left: '50%', top: '40%', transform: 'translateX(-50%)' };
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-[10020] w-60 rounded-xl border border-border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
      style={style}
    >
      {counter && <p className="mb-1 text-xs text-primary">{counter}</p>}
      <p className="leading-snug">{text}</p>
    </div>
  );
}
