// « Faire la revue », dans l'en-tête de « À décider ». Rendu pour qui a la revue
// (l'administrateur). Une fois la revue de la semaine enregistrée, il se fait
// discret et dit la date de la dernière.
import { Link } from 'react-router';
import { parseISO } from 'date-fns';
import { ClipboardCheck } from 'lucide-react';
import { useWeeklyReviews } from '@/modules/organizations/governance.hooks';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { PRIMARY, BUTTON } from './apercu-decisions.styles';
import { draftScope } from './weekly-review-draft';
import { reviewPath } from './weekly-review.links';
import { reviewWindow } from './weekly-review.helpers';

const WeeklyReviewEntry = ({ orgId, userId }: { orgId: string; userId: string }) => {
  const { t } = useT('orgAdmin');
  const { data: reviews = [] } = useWeeklyReviews(orgId);
  const last = reviews.find((r) => r.scopeType === 'org' || r.scopeType === 'subtree');
  const started = draftScope(orgId, userId);
  const done = !started && !!last && parseISO(last.createdAt) >= reviewWindow().thisWeekStart;

  return (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-x-2">
      {done && (
        <span className="text-xs text-[rgb(var(--color-text-muted))]">
          {t('lot8Review.doneOn', { date: formatDate(parseISO(last.createdAt), { day: 'numeric', month: 'short' }) })}
        </span>
      )}
      <Link
        to={reviewPath(started ?? 'base')}
        data-guide-id="overview-weekly-review"
        className={done
          ? `${BUTTON} text-[rgb(var(--color-accent-text))] hover:bg-[rgb(var(--color-hover))]`
          : PRIMARY}
      >
        {!done && <ClipboardCheck size={14} aria-hidden="true" />}
        {t(started ? 'lot8Review.resume' : done ? 'lot8Review.reopen' : 'lot8Review.start')}
      </Link>
    </div>
  );
};

export default WeeklyReviewEntry;
