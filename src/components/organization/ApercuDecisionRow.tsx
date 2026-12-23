// Une ligne de « À décider » : ce qu'elle dit, ses actions selon son type, et
// les choix qui se déplient dessous.
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { format, parseISO } from 'date-fns';
import { Check } from 'lucide-react';
import type { TeamTask, UpdateTeamTaskInput } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import { getDateLocale } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import type { Decision } from './apercu-decisions';
import { PRIMARY, SECONDARY } from './apercu-decisions.styles';
import { ReplyBox } from './ApercuDecisionChoices';
import { localDay } from './my-work.helpers';
import MemberAvatar from './MemberAvatar';
import { usePeriodLabel } from './absences/absence-labels';

const AbsenceCoverDialog = lazy(() => import('./absences/AbsenceCoverDialog'));

export type DecisionPanel = 'reply';

/** Ce que le bloc prête à ses lignes : mutations, droits et fenêtres existants. */
export interface DecisionApi {
  members: OrgMember[];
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
  const { t } = useT('orgAdmin');
  const { members, update, run, onOpenTask } = api;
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

  const view = (): { who: string; whoId?: string | null; title: string; detail: string; open?: () => void; actions: ReactNode; choices: ReactNode } => {
    const dueText = d.due
      ? d.due < localDay(new Date()) ? t('decisions.lateSince', { date: shortDay(d.due) }) : t('decisions.dueOn', { date: shortDay(d.due) })
      : '';
    const join = (parts: string[]) => parts.filter(Boolean).join(', ');

    if (d.kind === 'join') {
      const name = d.request.requesterName || d.request.requesterEmail || t('activity.someMember');
      const answer = (accept: boolean) =>
        run(d.key, () => api.respond(d.request.id, accept), t(accept ? 'decisions.done.accepted' : 'decisions.done.refused', { name }));
      return {
        who: name,
        title: name,
        detail: t('decisions.kind.join'),
        choices: null,
        actions: (
          <>
            <button type="button" className={SECONDARY} aria-label={t('decisions.aria.refuse', { name })} onClick={() => answer(false)}>{t('decisions.refuse')}</button>
            <button type="button" className={PRIMARY} aria-label={t('decisions.aria.accept', { name })} onClick={() => answer(true)}>{t('decisions.accept')}</button>
          </>
        ),
      };
    }

    if (d.kind === 'absence') {
      const name = nameOf(d.absence.userId);
      return {
        who: name,
        whoId: d.absence.userId,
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
      const names = task.assigneeIds.map(nameOf).slice(0, 2).join(', ');
      const who = task.assigneeIds.length > 0 ? nameOf(task.assigneeIds[0]) : name;
      const what = names ? t('decisions.kind.reviewBy', { name: names }) : t('decisions.kind.review');
      // La base refuserait : pas d'action, seulement la fiche.
      if (!d.actionable) {
        return {
          who,
          whoId: task.assigneeIds[0],
          title: name,
          detail: join([what, dueText, t('s1Raccords.reviewNoRight')]),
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
        who,
        whoId: task.assigneeIds[0],
        title: name,
        detail: join([what, dueText]),
        open,
        choices: null,
        actions: (
          <>
            <button type="button" className={SECONDARY} aria-label={t('decisions.aria.reject', { name })} onClick={() => run(d.key, () => decide(false), t('decisions.done.rejected', { name }), back)}>
              {t('decisions.refuse')}
            </button>
            <button type="button" className={PRIMARY} aria-label={t('decisions.aria.approve', { name })} onClick={() => run(d.key, () => decide(true), t('decisions.done.approved', { name }), back)}>
              {t('decisions.approve')}
            </button>
          </>
        ),
      };
    }

    const actor = d.notification.actorId;
    const read = () => api.markRead(task.id);
    return {
      who: nameOf(actor),
      whoId: actor,
      title: t('decisions.kind.waitsOn', { name: nameOf(actor), task: name }),
      detail: join([t('decisions.kind.mention', { name: nameOf(actor) }), dueText]),
      open,
      actions: (
        <>
          {disclosure('reply', t('decisions.reply'), t('decisions.aria.reply', { name }))}
          <button type="button" className={SECONDARY} aria-label={t('decisions.aria.markRead', { name })} onClick={() => run(d.key, read, t('decisions.done.read', { name }))}>
            <Check size={16} aria-hidden="true" />
          </button>
        </>
      ),
      choices: opened('reply') && (
        <ReplyBox
          taskId={task.id}
          authorId={actor}
          name={nameOf(actor)}
          // La réponse est partie : un « lu » refusé ne doit pas la faire renvoyer.
          onSent={() => run(d.key, () => read().catch(() => undefined), t('decisions.done.replied', { name: nameOf(actor) }))}
        />
      ),
    };
  };

  const r = view();
  const heading = (
    <>
      <span className="block text-base font-semibold text-[rgb(var(--color-text-primary))] line-clamp-2 md:truncate">{r.title}</span>
      <span className="block text-label text-[rgb(var(--color-text-muted))] line-clamp-2 md:truncate">{r.detail}</span>
    </>
  );
  return (
    <li data-decision={d.kind} className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-3">
        <div className="flex flex-1 min-w-0 items-center gap-3">
        <span className="shrink-0" aria-hidden="true"><MemberAvatar avatar={members.find((m) => m.userId === r.whoId)?.avatar} name={r.who} size={34} /></span>
        {r.open ? (
          <button type="button" onClick={r.open} className="flex-1 min-w-0 min-h-touch flex flex-col justify-center text-left rounded-lg hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]/60">
            {heading}
          </button>
        ) : (
          <div className="flex-1 min-w-0 min-h-touch flex flex-col justify-center">{heading}</div>
        )}
        </div>
        {r.actions && <div className="flex flex-wrap gap-2 shrink-0 max-md:[&>button:not(:last-child)]:flex-1 max-md:[&>button]:flex-1">{r.actions}</div>}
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
