// Le compte rendu en texte. Pur : les phrases arrivent déjà traduites.
// ⚠️ Il est enregistré dans la note (2 000 caractères, mig. 162) et les personnes
// en tension n'y sont jamais nommées, seulement comptées.

/** Borne de `org_weekly_reviews.note`. */
export const REPORT_MAX = 2000;

export interface ReportSection {
  title: string;
  lines: string[];
}

/**
 * Titre puis une section par bloc. Trop long : les dernières lignes de la
 * section la plus fournie tombent, et `more(n)` le dit.
 */
export function composeReport(
  heading: string,
  sections: ReportSection[],
  more: (count: number) => string,
  max = REPORT_MAX,
): string {
  const kept = sections.filter((s) => s.lines.length > 0).map((s) => ({ ...s, lines: [...s.lines], dropped: 0 }));
  const render = () =>
    [heading, ...kept.map((s) => [s.title, ...s.lines, ...(s.dropped ? [more(s.dropped)] : [])].join('\n'))].join('\n\n');
  let text = render();
  while (text.length > max) {
    const longest = kept.reduce((a, b) => (b.lines.length > a.lines.length ? b : a), kept[0]);
    if (!longest || longest.lines.length <= 1) return text.slice(0, max);
    longest.lines.pop();
    longest.dropped += 1;
    text = render();
  }
  return text;
}
