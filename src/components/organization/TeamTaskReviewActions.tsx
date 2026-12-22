// « Valider » / « Refuser » dans la fiche, pour le validateur désigné d'une tâche
// en revue. Rien tant que la base ne sait pas le faire (mig. 282).
import { useCanDecideAsValidator, useDecideTeamTaskReview, type TeamTask } from '@/modules/team-projects';
import { toast } from '@/lib/toast';
import { useT } from '@/i18n/useT';
import { PRIMARY, SECONDARY } from './apercu-decisions.styles';

interface Props {
  orgId: string;
  task: TeamTask;
  onDone: () => void;
}

const TeamTaskReviewActions = ({ orgId, task, onDone }: Props) => {
  const { t } = useT('orgAdmin');
  const allowed = useCanDecideAsValidator(true);
  const decide = useDecideTeamTaskReview(orgId);
  if (!allowed) return null;

  const { name } = task;
  const answer = (accept: boolean) => decide.mutate({ taskId: task.id, accept }, {
    onSuccess: () => {
      toast.success(t(accept ? 'decisions.done.approved' : 'decisions.done.rejected', { name }));
      onDone();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <div role="group" aria-label={t('decisions.kind.review')} className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] p-3">
      <span className="flex-1 text-sm font-semibold text-[rgb(var(--color-text-primary))]">{t('decisions.kind.review')}</span>
      <button type="button" className={PRIMARY} disabled={decide.isPending} aria-label={t('decisions.aria.approve', { name })} onClick={() => answer(true)}>{t('decisions.approve')}</button>
      <button type="button" className={SECONDARY} disabled={decide.isPending} aria-label={t('decisions.aria.reject', { name })} onClick={() => answer(false)}>{t('decisions.refuse')}</button>
    </div>
  );
};

export default TeamTaskReviewActions;
