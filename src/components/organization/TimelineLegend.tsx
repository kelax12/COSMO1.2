// Légende d'une ligne du planning : ce que disent les points et l'anneau.

import { useT } from '@/i18n/useT';

const TimelineLegend = () => {
  const { t: pf } = useT('portfolio');
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-[rgb(var(--color-text-muted))]">
      <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500" aria-hidden="true" />{pf('attention.legendOverdue')}</span>
      <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" aria-hidden="true" />{pf('attention.legendDone')}</span>
      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 mx-0.5 rounded-full bg-slate-400 ring-2 ring-amber-500" aria-hidden="true" />{pf('attention.legendCritical')}</span>
    </p>
  );
};

export default TimelineLegend;
