// ═══════════════════════════════════════════════════════════════════
// Grille du temps travaillé (mig. 270, maquettes 408 et 409).
//
// Élément principal du profil, en tête de toutes les vues. Une case par jour
// sur 26 semaines (colonnes = semaines, lignes = lundi → dimanche), cinq
// teintes à paliers fixes (`workTimeLevel`). Au-dessus : le total de la
// période ; au survol (au toucher sur mobile), le total du jour seul.
// La grille ne montre qu'un total par jour, jamais un élément.
// ═══════════════════════════════════════════════════════════════════
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { formatDurationMinutes } from '@/lib/duration';
import { getLocalDateString } from '@/lib/workTimeCalculator';
import { WORK_TIME_DAYS, workTimeLevel, type ProfileWorkTime } from '@/modules/profile';

const WEEKS = WORK_TIME_DAYS / 7;
const GAP = 3;

/** Opacité de l'accent par palier : 0 = fond neutre. */
const LEVEL_OPACITY = [0, 0.25, 0.5, 0.75, 1] as const;

interface Cell {
  key: string;
  date: Date;
  minutes: number;
  inWindow: boolean;
}

/** Semaines du lundi au dimanche, la dernière contenant `today`. Hors fenêtre : cases vides. */
function buildWeeks(today: Date, days: Record<string, number>): Cell[][] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (WORK_TIME_DAYS - 1));
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const offset = (start.getDay() + 6) % 7; // lundi = 0
  const first = new Date(start.getFullYear(), start.getMonth(), start.getDate() - offset);
  const weeks: Cell[][] = [];
  const cursor = new Date(first);
  while (cursor <= end) {
    const week: Cell[] = [];
    for (let d = 0; d < 7; d++) {
      const key = getLocalDateString(cursor);
      week.push({ key, date: new Date(cursor), minutes: days[key] ?? 0, inWindow: cursor >= start && cursor <= end });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

interface WorkTimeGridProps {
  workTime: ProfileWorkTime;
  now?: Date;
}

const WorkTimeGrid: React.FC<WorkTimeGridProps> = ({ workTime, now }) => {
  const { t } = useT('profile');
  const today = useMemo(() => now ?? new Date(), [now]);
  const weeks = useMemo(() => buildWeeks(today, workTime.days), [today, workTime.days]);
  const [selected, setSelected] = useState<Cell | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [cell, setCell] = useState(12);

  // Taille de case calculée sur la largeur : la grille remplit la carte.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const compute = () => {
      const w = el.clientWidth;
      if (w > 0) setCell(Math.max(8, Math.min(18, Math.floor((w - (weeks.length - 1) * GAP) / weeks.length))));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [weeks.length]);

  const dayLabel = (c: Cell) =>
    t('workTime.day', {
      duration: formatDurationMinutes(c.minutes),
      date: formatDate(c.date, { weekday: 'long', day: 'numeric', month: 'long' }),
    });

  return (
    <section aria-labelledby="work-time-title" className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3 mb-3 flex-wrap">
        <h2 id="work-time-title" className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">
          {t('workTime.title', { duration: formatDurationMinutes(workTime.totalMinutes) })}
        </h2>
        {/* Le total du jour survolé ; vide sinon (rien n'est réservé à un élément). */}
        <p className="text-xs text-[rgb(var(--color-text-secondary))] tabular-nums min-h-[1rem]" aria-live="polite">
          {selected ? dayLabel(selected) : t('workTime.period', { weeks: WEEKS })}
        </p>
      </div>
      <div ref={wrapRef} className="w-full overflow-hidden" onMouseLeave={() => setSelected(null)}>
        <div className="flex" style={{ gap: GAP }} role="grid" aria-label={t('workTime.gridLabel')}>
          {weeks.map((week) => (
            <div key={week[0].key} className="flex flex-col" style={{ gap: GAP }} role="row">
              {week.map((c) => {
                const level = workTimeLevel(c.minutes);
                return (
                  <button
                    key={c.key}
                    type="button"
                    role="gridcell"
                    disabled={!c.inWindow}
                    aria-label={c.inWindow ? dayLabel(c) : undefined}
                    onMouseEnter={() => c.inWindow && setSelected(c)}
                    onFocus={() => c.inWindow && setSelected(c)}
                    onClick={() => c.inWindow && setSelected((s) => (s?.key === c.key ? null : c))}
                    className="rounded-[3px] disabled:invisible focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--color-accent))]"
                    style={{
                      width: cell,
                      height: cell,
                      backgroundColor: level === 0
                        ? 'rgb(var(--color-hover))'
                        : `rgb(var(--color-accent-solid) / ${LEVEL_OPACITY[level]})`,
                      boxShadow: selected?.key === c.key ? '0 0 0 1.5px rgb(var(--color-text-primary))' : undefined,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-[rgb(var(--color-text-muted))]" aria-hidden="true">
        <span>{t('workTime.less')}</span>
        {LEVEL_OPACITY.map((o, i) => (
          <span
            key={i}
            className="inline-block rounded-[3px]"
            style={{ width: 10, height: 10, backgroundColor: i === 0 ? 'rgb(var(--color-hover))' : `rgb(var(--color-accent-solid) / ${o})` }}
          />
        ))}
        <span>{t('workTime.more')}</span>
      </div>
    </section>
  );
};

export default WorkTimeGrid;
