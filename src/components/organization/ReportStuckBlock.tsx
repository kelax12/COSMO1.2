import { TriangleAlert } from 'lucide-react';
import type { StuckBlock } from './report-insights.text';

const muted = 'text-[rgb(var(--color-text-muted))]';
const primary = 'text-[rgb(var(--color-text-primary))]';

interface ReportStuckBlockProps {
  title: string;
  note: string;
  blocks: StuckBlock[];
  /** Mesures écartées faute de pouvoir les calculer sur toutes les tâches. */
  warning: string | null;
}

/** « Ce qui coince » : une ligne par mesure, ses tâches les plus anciennes dessous. */
const ReportStuckBlock = ({ title, note, blocks, warning }: ReportStuckBlockProps) => {
  if (blocks.length === 0 && !warning) return null;
  return (
    <section
      aria-labelledby="report-stuck-title"
      className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 md:p-5"
    >
      <h3 id="report-stuck-title" className={`flex items-center gap-2 text-sm font-bold ${primary}`}>
        <TriangleAlert size={16} aria-hidden="true" className={muted} />
        {title}
      </h3>
      <p className={`text-xs mt-1 mb-2 ${muted}`}>{note}</p>
      <ul className="divide-y divide-[rgb(var(--color-border))]">
        {blocks.map((block) => (
          <li key={block.key} className="py-3">
            <div className="flex items-baseline justify-between gap-3">
              <h4 className={`text-sm font-semibold min-w-0 ${primary}`}>{block.title}</h4>
              <span className={`shrink-0 text-sm font-bold tabular-nums ${primary}`}>{block.value}</span>
            </div>
            {block.detail && <p className={`text-xs mt-0.5 ${muted}`}>{block.detail}</p>}
            {block.items.length > 0 && (
              <ul className="mt-1.5 space-y-1">
                {block.items.map((i) => (
                  <li key={i.id} className="flex flex-col md:flex-row md:items-baseline md:justify-between md:gap-3 text-sm">
                    <span className={`min-w-0 break-words ${primary}`}>{i.name}</span>
                    <span className={`md:shrink-0 text-xs ${muted}`}>{i.meta}</span>
                  </li>
                ))}
              </ul>
            )}
            {block.more && <p className={`text-xs mt-1 ${muted}`}>{block.more}</p>}
          </li>
        ))}
      </ul>
      {warning && <p className={`text-xs ${muted}`}>{warning}</p>}
    </section>
  );
};

export default ReportStuckBlock;
