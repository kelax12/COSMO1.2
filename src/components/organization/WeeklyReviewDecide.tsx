// « Ce qu'il faut trancher » : les retards restants et les tâches déjà
// tranchées, chacune à sa place d'origine.
import { useNavigate } from 'react-router';
import type { TeamTask } from '@/modules/team-projects';
import { useMyOrgPermissions, type OrgMember } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import { reviewPath } from './weekly-review.links';
import { Block, More } from './WeeklyReviewBlocks';
import WeeklyReviewTaskRow, { type ReviewRowActions } from './WeeklyReviewTaskRow';
import type { ReviewDecision } from './weekly-review-draft';
import type { ReviewData } from './use-review-data';

interface Props {
  orgId: string;
  data: ReviewData;
  members: OrgMember[];
  decisions: ReviewDecision[];
  pending: TeamTask[];
  /** Retards non tranchés au-delà de la liste. */
  hidden: number;
  actions: ReviewRowActions;
  scopeValue: string;
}

interface Row {
  id: string;
  due: string;
  task?: TeamTask;
  decision?: ReviewDecision;
}

const reviewRows = (pending: TeamTask[], decisions: ReviewDecision[], tasks: TeamTask[]): Row[] => {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return [
    ...pending.map((task): Row => ({ id: task.id, due: (task.deadline ?? '').slice(0, 10), task })),
    ...decisions.map((d): Row => ({ id: d.taskId, due: d.previous.deadline.slice(0, 10), task: byId.get(d.taskId), decision: d })),
  ].sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
};

const WeeklyReviewDecide = ({ orgId, data, members, decisions, pending, hidden, actions, scopeValue }: Props) => {
  const { t } = useT('orgAdmin');
  const navigate = useNavigate();
  const { canEditTask, canDeleteTask, assignableMembers } = useMyOrgPermissions(orgId);
  const rows = reviewRows(pending, decisions, data.tasks);

  const detail = (task: TeamTask) => [
    data.projects.find((p) => p.id === task.projectId)?.name,
    task.assigneeIds.map((id) => members.find((m) => m.userId === id)?.displayName).filter(Boolean).slice(0, 2).join(', '),
  ].filter(Boolean).join(' · ');
  const taskProps = (task: TeamTask | undefined) =>
    task
      ? {
          detail: detail(task),
          people: assignableMembers.filter((m) => !task.assigneeIds.includes(m.userId)),
          canEdit: canEditTask(task),
          canAbandon: canDeleteTask(task),
        }
      : { detail: '', people: [], canEdit: false, canAbandon: false };

  return (
    <Block
      id="review-decide"
      title={t('lot8Review.decideTitle')}
      aside={rows.length > 0 && (
        <span className="text-xs font-semibold tabular-nums text-[rgb(var(--color-text-muted))]" aria-live="polite">
          {t('lot8Review.decidedCount', { done: decisions.length, total: decisions.length + pending.length })}
        </span>
      )}
    >
      {rows.length === 0 ? (
        <p className="text-xs text-[rgb(var(--color-text-muted))]">{t('weeklyReview.arbitrageEmpty')}</p>
      ) : (
        <ul className="divide-y divide-[rgb(var(--color-border))]">
          {rows.map(({ id, task, decision }) => (
            <WeeklyReviewTaskRow
              key={id}
              task={task}
              decision={decision}
              {...taskProps(task)}
              actions={actions}
              onOpen={(taskId) => navigate(reviewPath(scopeValue, taskId))}
            />
          ))}
        </ul>
      )}
      <More count={hidden} />
    </Block>
  );
};

export default WeeklyReviewDecide;
