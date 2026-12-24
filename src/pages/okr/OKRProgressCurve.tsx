import React from 'react';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import type { Objective } from './okr-page-logic';
import { elapsedRatio, type CurvePoint } from './okr-board-logic';

/** Sous cette distance d'un bord, « Aujourd'hui » chevaucherait la date. */
const LABEL_GAP = 0.18;

interface Props {
  objective: Objective;
  points: CurvePoint[];
}

/** Progression réelle face au rythme prévu, du début à l'échéance. */
const OKRProgressCurve: React.FC<Props> = ({ objective, points }) => {
  const { t } = useT('okr');
  const elapsed = elapsedRatio(objective);
  if (elapsed === null) return null;
  const last = points[points.length - 1];
  const day = (iso: string) => formatDate(new Date(iso), { day: 'numeric', month: 'short' });

  return (
    <div className="mt-6" aria-hidden="true">
      <div className="relative h-36">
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
