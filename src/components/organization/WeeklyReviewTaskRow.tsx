// Une tâche à trancher : Réassigner, Reporter, Abandonner. Les choix se
// déplient sous la ligne ; une fois tranchée, la ligne dit ce qui a été décidé.
import { useEffect, useRef, useState } from 'react';
import { Undo2 } from 'lucide-react';
import type { TeamTask } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import { SECONDARY } from './apercu-decisions.styles';
import { decisionLabel } from './weekly-review-facts';
import { DateChoices, PersonChoices } from './ApercuDecisionChoices';
import { dayLabel } from './absences/day-label';
import type { ReviewDecision } from './weekly-review-draft';

export interface ReviewRowActions {
  reassign: (task: TeamTask, member: OrgMember) => Promise<void>;
  postpone: (task: TeamTask, day: string) => Promise<void>;
  abandon: (task: TeamTask) => Promise<void>;
  undo: (decision: ReviewDecision) => Promise<void>;
}

interface Props {
  task?: TeamTask;
  decision?: ReviewDecision;
  /** « Projet · personne ». */
  detail: string;
  people: OrgMember[];
  canEdit: boolean;
  canAbandon: boolean;
  actions: ReviewRowActions;
  onOpen: (taskId: string) => void;
}

const NAME = 'text-sm font-semibold text-[rgb(var(--color-text-primary))] line-clamp-2 md:truncate';

/** Le nom, le retard et « Projet · personne » ; il ouvre la fiche si la tâche existe encore. */
const Heading = ({ name, task, decision, detail, onOpen }: {
  name: string; task?: TeamTask; decision?: ReviewDecision; detail: string; onOpen: (taskId: string) => void;
}) => {
  const { t } = useT('orgAdmin');
  if (!task) {
    return (
      <div className="flex-1 min-w-0 min-h-touch flex flex-col justify-center">
        <span className={NAME}>{name}</span>
      </div>
    );
  }
  const day = (decision?.previous.deadline || task.deadline || '').slice(0, 10);
  const late = day ? t('decisions.lateSince', { date: dayLabel(day) }) : '';
  return (
    <button type="button" onClick={() => onOpen(task.id)} className="flex-1 min-w-0 min-h-touch flex flex-col justify-center text-left rounded-lg hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]/60">
      <span className={NAME}>{name}</span>
      <span className="text-xs text-[rgb(var(--color-text-muted))] line-clamp-2 md:truncate">{[late, detail].filter(Boolean).join(' · ')}</span>
    </button>
  );
};

type Panel = 'assign' | 'postpone';

/** Les trois gestes d'une tâche pas encore tranchée. */
const Buttons = ({ name, panel, busy, canAssign, canEdit, canAbandon, onToggle, onAbandon }: {
  name: string; panel: Panel | null; busy: boolean; canAssign: boolean; canEdit: boolean; canAbandon: boolean;
  onToggle: (panel: Panel) => void; onAbandon: () => void;
}) => {
  const { t } = useT('orgAdmin');
  const toggle = (type: Panel, text: string, aria: string) => (
    <button
      type="button"
      className={SECONDARY}
      disabled={busy}
      data-row-action=""
      aria-expanded={panel === type}
      aria-label={aria}
      onClick={() => onToggle(type)}
    >
      {text}
    </button>
  );
  return (
    <div className="flex flex-wrap gap-2 shrink-0">
      {canAssign && toggle('assign', t('decisions.reassign'), t('decisions.aria.reassign', { name }))}
      {canEdit && toggle('postpone', t('decisions.postpone'), t('decisions.aria.postpone', { name }))}
      {canAbandon && (
        <button type="button" className={SECONDARY} disabled={busy} data-row-action="" aria-label={t('lot8Review.abandonAria', { name })} onClick={onAbandon}>
          {t('lot8Review.abandon')}
        </button>
      )}
    </div>
  );
};

/** Ce qui a été décidé, et « Annuler ». */
const Outcome = ({ name, decision, busy, onUndo }: {
  name: string; decision: ReviewDecision; busy: boolean; onUndo: () => void;
}) => {
  const i18n = useT('orgAdmin');
  return (
    <div className="flex flex-wrap items-center gap-2 shrink-0">
      <span className="text-xs font-semibold text-[rgb(var(--color-text-secondary))]">{decisionLabel(i18n, decision)}</span>
      <button type="button" className={SECONDARY} disabled={busy} data-row-action="" aria-label={i18n.t('lot8Review.undoAria', { name })} onClick={onUndo}>
        <Undo2 size={13} aria-hidden="true" /> {i18n.t('decisions.undo')}
      </button>
    </div>
  );
};

/** Une action à la fois ; le bouton actionné disparaît, le focus passe au suivant. */
function useRowRun(decision: ReviewDecision | undefined, close: () => void) {
  const [busy, setBusy] = useState(false);
  const rowRef = useRef<HTMLLIElement>(null);
  const moveFocus = useRef(false);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    rowRef.current?.querySelector<HTMLButtonElement>('[data-row-action]')?.focus();
  }, [decision]);
  const run = async (apply: () => Promise<void>) => {
    setBusy(true);
    close();
    moveFocus.current = true;
    try {
      await apply();
    } catch {
      // Le hook de mutation a déjà dit l'échec ; la ligne reste à trancher.
      moveFocus.current = false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, rowRef, run };
}

const WeeklyReviewTaskRow = ({ task, decision, detail, people, canEdit, canAbandon, actions, onOpen }: Props) => {
  const { t } = useT('orgAdmin');
  const [panel, setPanel] = useState<Panel | null>(null);
  const { busy, rowRef, run } = useRowRun(decision, () => setPanel(null));
  const id = decision?.taskId ?? task?.id;
  const name = decision?.name ?? task?.name ?? '';
  const open = task && !decision ? task : null;

  return (
    <li ref={rowRef} data-review-task={id} className="py-2 first:pt-0 last:pb-0">
      <div className="flex flex-col md:flex-row md:items-center gap-2">
        <Heading name={name} task={task} decision={decision} detail={detail} onOpen={onOpen} />
        {decision && <Outcome name={name} decision={decision} busy={busy} onUndo={() => run(() => actions.undo(decision))} />}
        {open && (
          <Buttons
            name={name}
            panel={panel}
            busy={busy}
            canAssign={canEdit && people.length > 0}
            canEdit={canEdit}
            canAbandon={canAbandon}
            onToggle={(type) => setPanel((p) => (p === type ? null : type))}
            onAbandon={() => run(() => actions.abandon(open))}
          />
        )}
      </div>
      {open && panel && (
        <div className="mt-2">
          {panel === 'assign' ? (
            <PersonChoices people={people} label={t('decisions.aria.reassign', { name })} onPick={(m) => run(() => actions.reassign(open, m))} />
          ) : (
            <DateChoices value={open.deadline} onClose={() => setPanel(null)} onPick={(day) => run(() => actions.postpone(open, day))} />
          )}
        </div>
      )}
    </li>
  );
};

export default WeeklyReviewTaskRow;
