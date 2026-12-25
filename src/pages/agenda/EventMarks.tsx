import React from 'react';
import { Check, CheckSquare } from 'lucide-react';
import { useT } from '@/i18n/useT';

interface Props {
  needsReview: boolean;
  taskDone: boolean;
  /** Pastille « ce créneau attend une décision », rendue par la page. */
  badge?: React.ReactNode;
  className?: string;
}

/**
 * Les repères d'un évènement lié à une tâche. L'icône TÂCHE est un état
 * permanent et informatif (`pointer-events-none` : le clic traverse jusqu'au
 * bloc) ; la pastille « ! » est transitoire et PORTE une action. Jamais fusionnés.
 */
const EventMarks: React.FC<Props> = ({ needsReview, taskDone, badge, className = 'opacity-75' }) => {
  const { t } = useT('agenda');
  return (
    <span className="absolute top-0.5 right-0.5 flex flex-col items-center gap-0.5">
      <CheckSquare className={`h-[14.4px] w-[14.4px] shrink-0 pointer-events-none ${className}`} aria-label={t('event.linkedToTask')} />
      {/* Le clic ne remonte pas au bloc : il ouvrirait la fiche par-dessus le menu demandé. */}
      {needsReview && badge && <span onClick={(e) => e.stopPropagation()}>{badge}</span>}
      {!needsReview && taskDone && (
        <span
          className="flex h-[19.2px] w-[19.2px] shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow ring-1 ring-emerald-900/30"
          title={t('event.taskDone')}
          aria-label={t('event.taskDone')}
        >
          <Check className="h-3 w-3 pointer-events-none" aria-hidden="true" strokeWidth={3} />
        </span>
      )}
    </span>
  );
};

export default EventMarks;
