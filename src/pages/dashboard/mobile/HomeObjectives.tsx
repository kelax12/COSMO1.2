import React from 'react';
import { useNavigate } from 'react-router';
import { ProgressTrack } from '@/components/mobile';
import { getProgress } from '@/pages/okr/okr-page-logic';
import { useOkrs } from '@/modules/okrs';
import { useT } from '@/i18n/useT';
import { EmptyLine, HomeBlock, ROW_LINE, RowsSkeleton } from './home-parts';

const VISIBLE = 3;

const HomeObjectives: React.FC = () => {
  const { t } = useT('dashboard');
  const { t: tCommon } = useT('common');
  const navigate = useNavigate();
  const { data: okrs = [], isLoading } = useOkrs();
  const active = okrs.filter((okr) => !okr.completed).slice(0, VISIBLE);

  return (
    <HomeBlock tone="okr" title={tCommon('nav.objectives')} onOpen={() => navigate('/okr')}>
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
        {active.map((okr) => {
          const progress = getProgress(okr.keyResults);
          return (
            <li key={okr.id}>
              <button
                type="button"
                onClick={() => navigate('/okr')}
                className="flex min-h-[66px] w-full flex-col justify-center gap-2.5 text-left"
              >
                <span className="flex items-center gap-3 text-body text-[rgb(var(--color-text-primary))]">
                  <span className="min-w-0 flex-1 truncate font-medium">{okr.title}</span>
                  <span className="shrink-0 font-hero text-title font-bold tabular-nums">{progress} %</span>
                </span>
                <ProgressTrack value={progress} className="h-2" />
              </button>
            </li>
          );
        })}
      </ul>
    </HomeBlock>
  );
};

export default HomeObjectives;
