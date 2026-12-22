// Les trois blocs de constat de la revue : avancé, dérapé, en tension.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useT } from '@/i18n/useT';
import { useAwayLabel } from './absences/away-label';
import { formatDuration } from './team-projects.helpers';
import { reviewPath } from './weekly-review.links';
import { comparisonLine, riskLine, slippedLine } from './weekly-review-facts';
import type { SlippedTask } from './weekly-review.helpers';
import type { ReviewData } from './use-review-data';
import { CARD, TITLE } from './MyWorkCards';

/** Lignes montrées par liste avant « et N autres ». */
const LIST_SHOWN = 5;

const MUTED = 'text-xs text-[rgb(var(--color-text-muted))]';
const LINE = 'text-sm text-[rgb(var(--color-text-primary))]';

export const Block = ({ id, title, aside, guideId, children }: {
  id: string; title: string; aside?: ReactNode; guideId?: string; children: ReactNode;
}) => (
  <section className={CARD} aria-labelledby={id} data-guide-id={guideId}>
    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
      <h2 id={id} className={TITLE}>{title}</h2>
      {aside}
    </div>
    {children}
  </section>
);

export const More = ({ count }: { count: number }) => {
  const { tp } = useT('orgAdmin');
  return count > 0 ? <p className={MUTED}>{tp('lot8Review.andMore', count)}</p> : null;
};

export const ProgressBlock = ({ data }: { data: ReviewData }) => {
  const i18n = useT('orgAdmin');
  return (
    <Block id="review-progress" title={i18n.t('weeklyReview.progressTitle')} guideId="weekly-review-progress">
      <p className={LINE}>
        <span className="font-bold tabular-nums">{i18n.tp('lot8Review.completed', data.review.completedThisWeek)}</span>
        , {comparisonLine(i18n, data.review)}
      </p>
    </Block>
  );
};

const Projects = ({ risks }: { risks: ReviewData['risks'] }) => {
  const i18n = useT('orgAdmin');
  if (risks.atRisk.length === 0 && risks.holding === 0) return null;
  return (
    <div>
      <h3 className={`${MUTED} font-semibold mb-1`}>{i18n.t('lot8Review.projects')}</h3>
      <ul className="space-y-1">
        {risks.atRisk.slice(0, LIST_SHOWN).map((r) => <li key={r.project.id} className={LINE}>{riskLine(i18n, r)}</li>)}
      </ul>
      <More count={risks.atRisk.length - LIST_SHOWN} />
      {risks.holding > 0 && <p className={MUTED}>{i18n.tp('lot8Review.projectsHolding', risks.holding)}</p>}
    </div>
  );
};

export const SlippedBlock = ({ data, slipped, scopeValue }: {
  data: ReviewData; slipped: SlippedTask[]; scopeValue: string;
}) => {
  const i18n = useT('orgAdmin');
  return (
    <Block id="review-slipped" title={i18n.t('weeklyReview.slippedTitle')} guideId="weekly-review-slipped">
      <div className="space-y-3">
        {slipped.length === 0 ? (
          <p className={MUTED}>{i18n.t('weeklyReview.slippedEmpty')}</p>
        ) : (
          <div>
            <ul>
              {slipped.slice(0, LIST_SHOWN).map((s) => (
                <li key={s.taskId}>
                  <Link to={reviewPath(scopeValue, s.taskId)} className={`${LINE} flex items-center min-h-11 md:min-h-8 rounded-lg hover:bg-[rgb(var(--color-hover))]`}>
                    {slippedLine(i18n, s)}
                  </Link>
                </li>
              ))}
            </ul>
            <More count={slipped.length - LIST_SHOWN} />
          </div>
        )}
        <Projects risks={data.risks} />
        {data.okrPercent !== null && <p className={LINE}>{i18n.t('lot8Review.okrAverage', { percent: data.okrPercent })}</p>}
      </div>
    </Block>
  );
};

export const TensionBlock = ({ orgId, data }: { orgId: string; data: ReviewData }) => {
  const { t } = useT('orgAdmin');
  const awayLabel = useAwayLabel(orgId);
  const rows = [
    ...data.review.overloaded.map((m) => ({
      id: m.userId,
      name: m.name,
      load: t('weeklyReview.workload', { duration: formatDuration(m.estimatedMinutes), open: m.open }),
    })),
    ...data.absent.map((m) => ({ id: m.userId, name: m.displayName, load: '' })),
  ];
  return (
    <Block id="review-tension" title={t('weeklyReview.tensionTitle')}>
      {rows.length === 0 ? (
        <p className={MUTED}>{t('weeklyReview.tensionEmpty')}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((m) => (
            <li key={m.id} className={LINE}>
              <span className="font-semibold">{m.name}</span>
              {m.load && ` · ${m.load}`}
              <span className="block text-xs text-[rgb(var(--color-text-secondary))]">{awayLabel(m.id)}</span>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
};
