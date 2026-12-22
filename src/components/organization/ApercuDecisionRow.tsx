// Une ligne de « À décider » : ce qu'elle dit, ses actions selon son type, et
// les choix qui se déplient dessous.
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { format, parseISO } from 'date-fns';
import type { TeamTask, UpdateTeamTaskInput } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import { getDateLocale } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import type { Decision } from './apercu-decisions';
import { PRIMARY, SECONDARY } from './apercu-decisions.styles';
import { DateChoices, PersonChoices, ReplyBox } from './ApercuDecisionChoices';
import { localDay } from './my-work.helpers';
import { usePeriodLabel } from './absences/absence-labels';

const AbsenceCoverDialog = lazy(() => import('./absences/AbsenceCoverDialog'));

export type DecisionPanel = 'assign' | 'postpone' | 'reply';

/** Ce que le bloc prête à ses lignes : mutations, droits et fenêtres existants. */
export interface DecisionApi {
  me: string;
  members: OrgMember[];
  assignableMembers: OrgMember[];
  canEditTask: (task: TeamTask) => boolean;
  /** `task.editAny` : garde « Annuler » après une réassignation. */
  editAny: boolean;
  update: (task: TeamTask, input: UpdateTeamTaskInput) => Promise<unknown>;
  /** Décision du validateur sans autre droit (mig. 282). */
  decide: (task: TeamTask, accept: boolean) => Promise<unknown>;
  respond: (requestId: string, accept: boolean) => Promise<unknown>;
  markRead: (taskId: string) => Promise<unknown>;
  run: (key: string, apply: () => Promise<unknown>, done: string, undo?: () => Promise<unknown>) => void;
  onOpenTask: (task: TeamTask) => void;
}

interface Props {
  decision: Decision;
  api: DecisionApi;
  panel: DecisionPanel | null;
  onToggle: (type: DecisionPanel) => void;
}

const shortDay = (day: string) => format(parseISO(day), 'd MMM', { locale: getDateLocale() });

const ApercuDecisionRow = ({ decision: d, api, panel, onToggle }: Props) => {
  const { t, tp } = useT('orgAdmin');
  const { me, members, assignableMembers, canEditTask, update, run, onOpenTask } = api;
  const nameOf = (id?: string | null) =>
    members.find((m) => m.userId === id)?.displayName ?? t('activity.someMember');
  const periodLabel = usePeriodLabel();
  const [covering, setCovering] = useState(false);
  const panelId = `decision-panel-${d.key.replace(/[^\w-]/g, '-')}`;
  const opened = (type: DecisionPanel) => panel === type;

  const disclosure = (type: DecisionPanel, label: string, aria: string) => (
    <button
      type="button"
      className={SECONDARY}
      aria-expanded={opened(type)}
      aria-controls={opened(type) ? panelId : undefined}
      aria-label={aria}
      onClick={() => onToggle(type)}
    >
      {label}
    </button>
  );

  const view = (): { title: string; detail: string; open?: () => void; actions: ReactNode; choices: ReactNode } => {
    const dueText = d.due
      ? d.due < localDay(new Date()) ? t('decisions.lateSince', { date: shortDay(d.due) }) : t('decisions.dueOn', { date: shortDay(d.due) })
      : '';
    const join = (parts: string[]) => parts.filter(Boolean).join(' · ');

    if (d.kind === 'join') {
      const name = d.request.requesterName || d.request.requesterEmail || t('activity.someMember');
      const answer = (accept: boolean) =>
        run(d.key, () => api.respond(d.request.id, accept), t(accept ? 'decisions.done.accepted' : 'decisions.done.refused', { name }));
      return {
        title: name,
        detail: t('decisions.kind.join'),
        choices: null,
        actions: (
          <>
            <button type="button" className={PRIMARY} aria-label={t('decisions.aria.accept', { name })} onClick={() => answer(true)}>{t('decisions.accept')}</button>
            <button type="button" className={SECONDARY} aria-label={t('decisions.aria.refuse', { name })} onClick={() => answer(false)}>{t('decisions.refuse')}</button>
          </>
        ),
      };
    }

    if (d.kind === 'absence') {
      const name = nameOf(d.absence.userId);
      return {
        title: name,
        detail: join([t('s1Raccords.decisionCover'), periodLabel(d.absence)]),
        choices: null,
        actions: (
          <button type="button" className={PRIMARY} aria-haspopup="dialog" aria-label={t('s1Raccords.chooseCoverAria', { name })} onClick={() => setCovering(true)}>
            {t('lot9Absences.chooseCover')}
          </button>
        ),
      };
    }

    const { task } = d;
    const name = task.name;
    const open = () => onOpenTask(task);

    if (d.kind === 'review') {
      const who = task.assigneeIds.map(nameOf).slice(0, 2).join(', ');
      // La base refuserait : pas d'action, seulement la fiche.
      if (!d.actionable) {
        return {
          title: name,
          detail: join([t('decisions.kind.review'), who, dueText, t('s1Raccords.reviewNoRight')]),
          open,
          choices: null,
          actions: (
            <button type="button" className={SECONDARY} aria-label={t('s1Raccords.openSheetAria', { name })} onClick={open}>
              {t('s1Raccords.openSheet')}
            </button>
          ),
        };
      }
      // Annuler remet la tâche en validation : il faut pouvoir l'écrire.
      const back = d.asValidator ? undefined : () => update(task, { status: 'review' });
      const decide = (accept: boolean) =>
        d.asValidator ? api.decide(task, accept) : update(task, accept ? { completed: true, status: 'done' } : { status: 'in_progress' });
      return {
        title: name,
        detail: join([t('decisions.kind.review'), who, dueText]),
        open,
        choices: null,
        actions: (
          <>
            <button type="button" className={PRIMARY} aria-label={t('decisions.aria.approve', { name })} onClick={() => run(d.key, () => decide(true), t('decisions.done.approved', { name }), back)}>
              {t('decisions.approve')}
            </button>
            <button type="button" className={SECONDARY} aria-label={t('decisions.aria.reject', { name })} onClick={() => run(d.key, () => decide(false), t('decisions.done.rejected', { name }), back)}>
              {t('decisions.refuse')}
            </button>
          </>
        ),
      };
    }

    if (d.kind === 'mention') {
      const actor = d.notification.actorId;
      const read = () => api.markRead(task.id);
      return {
        title: name,
        detail: join([t('decisions.kind.mention', { name: nameOf(actor) }), dueText]),
        open,
        actions: (
          <>
            {disclosure('reply', t('decisions.reply'), t('decisions.aria.reply', { name }))}
            <button type="button" className={SECONDARY} aria-label={t('decisions.aria.markRead', { name })} onClick={() => run(d.key, read, t('decisions.done.read', { name }))}>
              {t('decisions.markRead')}
            </button>
          </>
        ),
        choices: opened('reply') && (
          <ReplyBox taskId={task.id} authorId={actor} name={nameOf(actor)} onSent={() => run(d.key, read, t('decisions.done.replied', { name: nameOf(actor) }))} />
        ),
      };
    }

    const waiting = [...new Set(d.waiting.flatMap((w) => w.assigneeIds))].map(nameOf);
    const detail = join([
      waiting.length > 0
        ? t('decisions.kind.blocking', { names: waiting.slice(0, 2).join(', ') })
        : tp('waiting.blockingTasks', d.waiting.length),
      dueText,
    ]);
    if (!canEditTask(task)) return { title: name, detail, open, actions: null, choices: null };

    const previous = { status: task.status, assigneeIds: task.assigneeIds, deadline: task.deadline };
    const toValidator = !!task.validatorId && task.validatorId !== me;
    const people = assignableMembers.filter((m) => m.userId !== me && !task.assigneeIds.includes(m.userId));
    // Annuler une réassignation suppose de pouvoir encore écrire la tâche après
    // l'avoir confiée à quelqu'un d'autre.
    const keepsAccess = api.editAny || task.createdBy === me;
    return {
      title: name,
      detail,
      open,
      actions: (
        <>
          <button
            type="button"
            className={PRIMARY}
            aria-label={t('decisions.aria.unblock', { name })}
            onClick={() => run(d.key, () => update(task, { completed: true }), t(toValidator ? 'decisions.done.sentToReview' : 'decisions.done.unblocked', { name }), () => update(task, { status: previous.status }))}
          >
            {t('decisions.unblock')}
          </button>
          {people.length > 0 && disclosure('assign', t('decisions.reassign'), t('decisions.aria.reassign', { name }))}
          {disclosure('postpone', t('decisions.postpone'), t('decisions.aria.postpone', { name }))}
        </>
      ),
      choices: opened('assign') ? (
        <PersonChoices
          people={people}
          label={t('decisions.aria.reassign', { name })}
          onPick={(m) => run(
            d.key,
            () => update(task, { assigneeIds: [...task.assigneeIds.filter((id) => id !== me), m.userId] }),
            t('decisions.done.reassigned', { name, person: m.displayName }),
            keepsAccess ? () => update(task, { assigneeIds: previous.assigneeIds }) : undefined,
          )}
        />
      ) : opened('postpone') ? (
        <DateChoices
          value={task.deadline}
          onPick={(day) => run(
            d.key,
            () => update(task, { deadline: day }),
            t('decisions.done.postponed', { name, date: shortDay(day) }),
            previous.deadline ? () => update(task, { deadline: previous.deadline }) : undefined,
          )}
        />
      ) : null,
    };
  };

  const r = view();
  const heading = (
    <>
      <span className="block text-sm font-semibold text-[rgb(var(--color-text-primary))] line-clamp-2 md:truncate">{r.title}</span>
      <span className="block text-xs text-[rgb(var(--color-text-muted))] line-clamp-2 md:truncate">{r.detail}</span>
    </>
  );
  return (
    <li data-decision={d.kind} className="py-2 first:pt-0 last:pb-0">
      <div className="flex flex-col md:flex-row md:items-center gap-2">
        {r.open ? (
          <button type="button" onClick={r.open} className="flex-1 min-w-0 min-h-touch flex flex-col justify-center text-left rounded-lg hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]/60">
            {heading}
          </button>
        ) : (
          <div className="flex-1 min-w-0 min-h-touch flex flex-col justify-center">{heading}</div>
        )}
        {r.actions && <div className="flex flex-wrap gap-2 shrink-0">{r.actions}</div>}
      </div>
      {r.choices && <div id={panelId} className="mt-2">{r.choices}</div>}
      {covering && d.kind === 'absence' && (
        <Suspense fallback={null}>
          <AbsenceCoverDialog orgId={d.absence.orgId} userId={d.absence.userId} period={d.absence} saved={d.absence} onClose={() => setCovering(false)} />
        </Suspense>
      )}
    </li>
  );
};

export default ApercuDecisionRow;
