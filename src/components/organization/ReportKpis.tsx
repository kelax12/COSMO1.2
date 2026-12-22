import type { Translator } from '@/i18n/useT';
import type { Delta, PeriodComparison, ReportPeriodKind } from '@/modules/org-reports';
import { deltaText } from './report-insights.text';

const muted = 'text-[rgb(var(--color-text-muted))]';
const primary = 'text-[rgb(var(--color-text-primary))]';

export interface ReportKpi {
  label: string;
  value: number;
  /** `null` : la période précédente ne permet pas de comparer. */
  change: Delta | null;
}

interface ReportKpisProps {
  tr: Pick<Translator<'orgAdmin'>, 't' | 'tp' | 'locale'>;
  kind: ReportPeriodKind;
  kpis: ReportKpi[];
  comparison: PeriodComparison | null;
  reading: string | null;
}

/** La phrase de lecture, puis chaque chiffre clé comparé à la période précédente. */
const ReportKpis = ({ tr, kind, kpis, comparison, reading }: ReportKpisProps) => (
  <>
    {reading && <p className={`text-base font-semibold ${primary}`}>{reading}</p>}
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {kpis.map((k) => (
        <div key={k.label} className="rounded-xl bg-[rgb(var(--color-hover))] p-3 md:p-4">
          <div className={`text-xs ${muted}`}>{k.label}</div>
          <div className={`text-2xl font-bold tabular-nums ${primary}`}>{k.value}</div>
          {k.change && comparison && (
            <div className={`text-xs mt-0.5 first-letter:uppercase ${muted}`}>{deltaText(tr, kind, comparison, k.change)}</div>
          )}
        </div>
      ))}
    </div>
  </>
);

export default ReportKpis;
