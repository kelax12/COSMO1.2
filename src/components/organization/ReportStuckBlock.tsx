import type { StuckRow } from './report-insights.text';

const DOT: Record<StuckRow['kind'], string> = { blocked: 'bg-red-600', validation: 'bg-violet-500' };

interface ReportStuckBlockProps {
  title: string;
  rows: StuckRow[];
  /** Ce que veut dire chaque couleur. */
  legend: Record<StuckRow['kind'], string>;
  /** Tâches au-delà de celles montrées. */
  more: string | null;
  empty: string;
}

/** « Ce qui bloque » : une ligne par tâche, la plus ancienne en tête, la barre dit depuis quand. */
const ReportStuckBlock = ({ title, rows, legend, more, empty }: ReportStuckBlockProps) => {
  const max = Math.max(1, ...rows.map((r) => r.days ?? 0));
  return (
    <section aria-labelledby="report-stuck-title" className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h3 id="report-stuck-title" className="text-base font-semibold text-[rgb(var(--color-text-primary))]">{title}</h3>
        {rows.length > 0 && (
          <span className="flex gap-4 text-label text-[rgb(var(--color-text-muted))]" aria-hidden="true">
            {(['blocked', 'validation'] as const).filter((k) => rows.some((r) => r.kind === k)).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${DOT[k]}`} />{legend[k]}</span>
            ))}
          </span>
        )}
      </div>
      {rows.length === 0 ? <p className="text-sm text-[rgb(var(--color-text-muted))]">{empty}</p> : (
        <ul className="divide-y divide-[rgb(var(--color-border-muted))]">
          {rows.map((r) => (
            <li key={`${r.kind}:${r.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_9rem] items-center gap-x-4 gap-y-1.5 py-2.5">
              <span className="min-w-0">
                <span className="block text-sm font-medium break-words text-[rgb(var(--color-text-primary))]">{r.name}</span>
                <span className="block text-label text-[rgb(var(--color-text-muted))]"><span className="sr-only">{legend[r.kind]}, </span>{r.project}</span>
              </span>
              <span className="max-md:order-last max-md:col-span-2 h-2 rounded-full bg-[rgb(var(--color-hover))] overflow-hidden" aria-hidden="true">
                <span className={`block h-full rounded-full ${DOT[r.kind]}`} style={{ width: `${Math.max(3, ((r.days ?? 0) / max) * 100)}%` }} />
              </span>
              <span className="text-sm text-right tabular-nums text-[rgb(var(--color-text-primary))]">{r.since}</span>
            </li>
          ))}
        </ul>
      )}
      {more && <p className="mt-2 text-label text-[rgb(var(--color-text-muted))]">{more}</p>}
    </section>
  );
};

export default ReportStuckBlock;
