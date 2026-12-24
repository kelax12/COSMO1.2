import React, { useState } from 'react';
import { formatDate, formatNumber } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import type { Objective } from './okr-page-logic';
import { curveAt, elapsedRatio, type CurvePoint } from './okr-board-logic';

/** Sous cette distance d'un bord, « Aujourd'hui » chevaucherait la date. */
const LABEL_GAP = 0.18;
/** Débord toléré après le dernier point, pour l'attraper sans viser au pixel. */
const HOVER_SLACK = 0.02;

interface Props {
  objective: Objective;
  points: CurvePoint[];
}

/** Progression réelle face au rythme prévu, du début à l'échéance. */
const OKRProgressCurve: React.FC<Props> = ({ objective, points }) => {
  const { t } = useT('okr');
  const [hoverX, setHoverX] = useState<number | null>(null);
  const elapsed = elapsedRatio(objective);
  if (elapsed === null) return null;
  const last = points[points.length - 1];
  const day = (at: string | number) => formatDate(new Date(at), { day: 'numeric', month: 'short' });
  const start = new Date(objective.startDate).getTime();
  const end = new Date(objective.endDate).getTime();
  const hovered = hoverX !== null && last && hoverX <= last.x + HOVER_SLACK
    ? curveAt(points, Math.min(hoverX, last.x))
    : null;

  const followPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (box.width > 0) setHoverX(Math.min(Math.max((e.clientX - box.left) / box.width, 0), 1));
  };

  return (
    <div className="mt-6" aria-hidden="true">
      <div className="relative h-36" onPointerMove={followPointer} onPointerDown={followPointer} onPointerLeave={() => setHoverX(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <line x1="0" y1="100" x2="100" y2="100" stroke="rgb(var(--color-border))" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <line x1="0" y1="100" x2="100" y2="0" stroke="rgb(var(--color-text-muted))" strokeWidth="1.5" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
          {points.length > 1 && (
            <polyline
              points={points.map((p) => `${p.x * 100},${100 - p.y}`).join(' ')}
              fill="none"
              stroke="rgb(var(--color-accent))"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {last && (
          <span
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[rgb(var(--color-accent))] ring-4 ring-[rgb(var(--color-surface))]"
            style={{ left: `${last.x * 100}%`, top: `${100 - last.y}%` }}
          />
        )}
        {hovered && (
          <div className="pointer-events-none absolute inset-0 z-10">
            <span className="absolute inset-y-0 w-px bg-[rgb(var(--color-border))]" style={{ left: `${hovered.x * 100}%` }} />
            <span
              className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[rgb(var(--color-accent))] ring-4 ring-[rgb(var(--color-surface))]"
              style={{ left: `${hovered.x * 100}%`, top: `${100 - hovered.y}%` }}
            />
            {/* Décalée de sa propre largeur au prorata : elle ne sort jamais du graphique. */}
            <span
              data-testid="okr-curve-value"
              className="absolute whitespace-nowrap rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2.5 py-1.5 text-label text-[rgb(var(--color-text-secondary))] shadow-sm"
              style={{
                left: `${hovered.x * 100}%`,
                top: `${100 - hovered.y}%`,
                transform: `translate(${-hovered.x * 100}%, calc(-100% - 14px))`,
              }}
            >
              <span className="mr-2 font-medium tabular-nums text-[rgb(var(--color-text-primary))]">
                {formatNumber(hovered.y / 100, { style: 'percent', maximumFractionDigits: 0 })}
              </span>
              {day(start + hovered.x * (end - start))}
            </span>
          </div>
        )}
      </div>
      <div className="relative mt-2 flex justify-between text-xs text-[rgb(var(--color-text-muted))]">
        <span>{day(objective.startDate)}</span>
        {elapsed > LABEL_GAP && elapsed < 1 - LABEL_GAP && (
          <span className="absolute -translate-x-1/2" style={{ left: `${elapsed * 100}%` }}>{t('board.today')}</span>
        )}
        <span>{day(objective.endDate)}</span>
      </div>
      <p className="mt-2 flex items-center gap-2 text-xs text-[rgb(var(--color-text-muted))]">
        <span className="w-5 border-t-[1.5px] border-dashed border-[rgb(var(--color-text-muted))]" />
        {t('board.planned')}
      </p>
    </div>
  );
};

export default OKRProgressCurve;
