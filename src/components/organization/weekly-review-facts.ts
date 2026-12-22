// Les phrases de la revue : la page et le compte rendu disent les mêmes.
import type { useT } from '@/i18n/useT';
import { dayLabel } from './absences/day-label';
import { composeReport } from './weekly-review-report';
import type { ProjectRisk, SlippedTask, WeeklyReview } from './weekly-review.helpers';
import type { ReviewDecision } from './weekly-review-draft';

export type ReviewT = ReturnType<typeof useT<'orgAdmin'>>;

/** « Confiée à … », « Reportée au … », « Abandonnée ». */
export const decisionLabel = ({ t }: ReviewT, d: ReviewDecision): string => {
  if (d.kind === 'reassigned') return t('lot8Review.reassignedTo', { person: d.person ?? '' });
  if (d.kind === 'postponed') return t('lot8Review.postponedTo', { date: dayLabel(d.day ?? '') });
  return t('lot8Review.abandoned');
};

/** Toujours en nombre : « -100 % » sur deux tâches ne dit rien. */
export const comparisonLine = ({ t, tp }: ReviewT, review: WeeklyReview): string => {
  const delta = review.completedThisWeek - review.completedLastWeek;
  if (delta === 0) return t('lot8Review.sameAsLastWeek');
  return tp(delta > 0 ? 'lot8Review.moreThanLastWeek' : 'lot8Review.fewerThanLastWeek', Math.abs(delta));
};

export const slippedLine = ({ t }: ReviewT, s: SlippedTask): string =>
  t('lot8Review.pushed', { name: s.name, from: dayLabel(s.from.slice(0, 10)), to: dayLabel(s.to.slice(0, 10)) });

/** Une santé ne s'écrit que si elle est DÉCLARÉE ; sinon le fait seul. */
export const riskLine = ({ t, tp }: ReviewT, { project, overdue, endPassed }: ProjectRisk): string => {
  const facts = [
    project.health ? t(`lot8Review.declared.${project.health}`) : null,
    overdue > 0 ? tp('lot8Review.lateTasks', overdue) : endPassed ? t('lot8Review.endPassed') : null,
  ].filter(Boolean).join(', ');
  return facts ? t('lot8Review.projectLine', { name: project.name, facts }) : project.name;
};

interface Facts {
  range: string;
  review: WeeklyReview;
  slipped: SlippedTask[];
  atRisk: ProjectRisk[];
  okrPercent: number | null;
  decisions: ReviewDecision[];
  remaining: string[];
}

export function reviewText(i18n: ReviewT, f: Facts): string {
  const { t, tp } = i18n;
  const bullet = (line: string) => `- ${line}`;
  const okr = f.okrPercent === null ? [] : [t('lot8Review.okrAverage', { percent: f.okrPercent })];
  return composeReport(
    f.range,
    [
      {
        title: t('weeklyReview.progressTitle'),
        lines: [`${tp('lot8Review.completed', f.review.completedThisWeek)}, ${comparisonLine(i18n, f.review)}`],
      },
      {
        title: t('weeklyReview.slippedTitle'),
        lines: [...f.slipped.map((s) => slippedLine(i18n, s)), ...f.atRisk.map((r) => riskLine(i18n, r)), ...okr].map(bullet),
      },
      {
        // Comptées, jamais nommées : le texte est enregistré (mig. 162).
        title: t('weeklyReview.tensionTitle'),
        lines: f.review.overloaded.length > 0 ? [tp('lot8Review.overloadedCount', f.review.overloaded.length)] : [],
      },
      { title: t('lot8Review.decisionsTitle'), lines: f.decisions.map((d) => bullet(`${d.name} : ${decisionLabel(i18n, d)}`)) },
      { title: t('lot8Review.remainingTitle'), lines: f.remaining.map(bullet) },
    ],
    (count) => tp('lot8Review.andMore', count),
  );
}
