export interface ReportKpi {
  label: string;
  value: number;
}

/** Les chiffres de la période, en grand. Aucune comparaison : des faits. */
const ReportKpis = ({ kpis }: { kpis: ReportKpi[] }) => (
  <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 py-3">
    {kpis.map((k) => (
      <div key={k.label} className="flex flex-col-reverse justify-end">
        <dt className="text-label text-[rgb(var(--color-text-muted))]">{k.label}</dt>
        <dd className={`text-4xl font-bold tracking-tight tabular-nums ${k.value === 0 ? 'text-[rgb(var(--color-text-muted))]' : 'text-[rgb(var(--color-text-primary))]'}`}>{k.value}</dd>
      </div>
    ))}
  </dl>
);

export default ReportKpis;
