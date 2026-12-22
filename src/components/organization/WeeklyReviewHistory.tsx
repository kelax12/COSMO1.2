// Les revues précédentes du même périmètre, relues depuis la page.
import { parseISO } from 'date-fns';
import type { WeeklyReview } from '@/modules/organizations/governance.types';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { CARD, TITLE } from './MyWorkCards';

const HISTORY_SHOWN = 12;

const WeeklyReviewHistory = ({ reviews }: { reviews: WeeklyReview[] }) => {
  const { t } = useT('orgAdmin');
  return (
    <section className={CARD} aria-labelledby="review-history-title">
      <h2 id="review-history-title" className={`${TITLE} mb-2`}>{t('weeklyReview.historyTitle')}</h2>
      {reviews.length === 0 ? (
        <p className="text-xs text-[rgb(var(--color-text-muted))]">{t('weeklyReview.historyEmpty')}</p>
      ) : (
        <ul className="divide-y divide-[rgb(var(--color-border))]">
          {reviews.slice(0, HISTORY_SHOWN).map((r) => (
            <li key={r.id}>
              <details>
                <summary className="min-h-11 py-2 cursor-pointer text-sm text-[rgb(var(--color-text-primary))] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]/60">
                  <span className="font-semibold">{formatDate(parseISO(r.createdAt), { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                  <span className="block text-xs text-[rgb(var(--color-text-muted))]">
                    {t('weeklyReview.historyLine', {
                      completed: r.summary.completed ?? 0,
                      slipped: r.summary.slipped ?? 0,
                      blocked: r.summary.blocked ?? 0,
                      overloaded: r.summary.overloaded ?? 0,
                    })}
                  </span>
                </summary>
                <p className="pb-3 text-sm text-[rgb(var(--color-text-secondary))] whitespace-pre-line break-words">
                  {r.note || t('lot8Review.noReport')}
                </p>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default WeeklyReviewHistory;
