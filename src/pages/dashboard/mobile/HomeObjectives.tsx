import React from 'react';
import { useNavigate } from 'react-router';
import { ProgressTrack, SectionLink, SectionTitle } from '@/components/mobile';
import { getProgress } from '@/pages/okr/okr-page-logic';
import { useOkrs } from '@/modules/okrs';
import { useT } from '@/i18n/useT';
import { EmptyLine, HomeCard, ROW_LINE, RowsSkeleton } from './home-parts';

const VISIBLE = 3;

const HomeObjectives: React.FC = () => {
  const { t } = useT('dashboard');
  const { t: tCommon } = useT('common');
  const navigate = useNavigate();
  const { data: okrs = [], isLoading } = useOkrs();
  const active = okrs.filter((okr) => !okr.completed).slice(0, VISIBLE);

  return (
    <section>
      <SectionTitle
        title={tCommon('nav.objectives')}
        action={<SectionLink onClick={() => navigate('/okr')}>{t('home.seeAll')}</SectionLink>}
      />
      <HomeCard>
        {isLoading && active.length === 0 && <RowsSkeleton />}
        {!isLoading && active.length === 0 && (
          <>
            <EmptyLine>{t('okrs.empty.description')}</EmptyLine>
            <button
              type="button"
              onClick={() => navigate('/okr', { state: { openCreate: true } })}
              className={`min-h-touch w-full text-left text-body font-medium text-[rgb(var(--color-accent))] ${ROW_LINE}`}
            >
              {t('okrs.empty.action')}
            </button>
          </>
        )}
        <ul>
          {active.map((okr, index) => {
            const progress = getProgress(okr.keyResults);
            return (
              <li key={okr.id} className={index > 0 ? ROW_LINE : ''}>
                <button
                  type="button"
                  onClick={() => navigate('/okr')}
                  aria-label={t('home.progressAria', { title: okr.title, pct: progress })}
                  className="flex min-h-[70px] w-full flex-col justify-center gap-2.5 pr-4 text-left"
                >
                  <span className="flex items-center gap-3 text-body text-[rgb(var(--color-text-primary))]">
                    <span className="min-w-0 flex-1 truncate font-medium">{okr.title}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{progress} %</span>
                  </span>
                  <ProgressTrack value={progress} />
                </button>
              </li>
            );
          })}
        </ul>
      </HomeCard>
    </section>
  );
};

export default HomeObjectives;
