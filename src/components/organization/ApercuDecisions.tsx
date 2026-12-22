// « À décider » : toujours en tête de l'Aperçu, pleine largeur, hors de la
// grille de widgets (ni déplaçable ni retirable). Chaque ligne se traite sur
// place avec les mutations et les droits de l'app ; la fiche s'ouvre au titre.
// Sur mobile, une décision à la fois.
import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { ChevronLeft, ChevronRight, CircleCheckBig, Undo2 } from 'lucide-react';
import { useDecideTeamTaskReview, useUpdateTeamTask, type TeamTask } from '@/modules/team-projects';
import {
  useMarkTaskNotificationsRead,
  useMyOrgPermissions,
  useRespondJoinRequest,
  type OrgMember,
} from '@/modules/organizations';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import { useT } from '@/i18n/useT';
import { DECISIONS_PREVIEW } from './apercu-decisions';
import { BUTTON, SECONDARY } from './apercu-decisions.styles';
import WeeklyReviewEntry from './WeeklyReviewEntry';
import ApercuDecisionRow, { type DecisionApi, type DecisionPanel } from './ApercuDecisionRow';
import { restoreDecision, settleDecision, useApercuDecisions } from './apercu-decisions.hooks';
import { CARD, TITLE } from './MyWorkCards';

/** Distance horizontale à partir de laquelle un glissement change de décision. */
const SWIPE_PX = 50;

interface Status {
  text: string;
  undo?: () => void;
}

interface Props {
  orgId: string;
  currentUserId?: string;
  members: OrgMember[];
  onOpenTask: (task: TeamTask) => void;
}

const ApercuDecisions = ({ orgId, currentUserId, members, onOpenTask }: Props) => {
  const { t } = useT('orgAdmin');
  const me = currentUserId ?? '';
  // La revue reste à l'administrateur (mig. 229).
  const reviewEntry = members.some((m) => m.userId === me && m.role === 'admin')
    && <WeeklyReviewEntry orgId={orgId} userId={me} />;
  const { items, count, isLoading } = useApercuDecisions(orgId, currentUserId);
  const updateTask = useUpdateTeamTask(orgId);
  const decideReview = useDecideTeamTaskReview(orgId);
  const respond = useRespondJoinRequest();
  const markRead = useMarkTaskNotificationsRead(orgId);
  const { can, canEditTask, assignableMembers } = useMyOrgPermissions(orgId);
  const isMobile = useIsMobile();

  const [panel, setPanel] = useState<{ key: string; type: DecisionPanel } | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [index, setIndex] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  // La ligne traitée disparaît avec le bouton qui avait le focus : on le pose
  // sur l'annonce (et son « Annuler ») au lieu de le perdre.
  useEffect(() => {
    if (!status || !moveFocus.current) return;
    moveFocus.current = false;
    (statusRef.current?.querySelector('button') ?? statusRef.current)?.focus();
  }, [status]);

  const current = Math.min(index, Math.max(0, count - 1));

  /**
   * La ligne part tout de suite, l'annonce attend le serveur. Un refus la remet.
   */
  const run = async (key: string, apply: () => Promise<unknown>, done: string, undo?: () => Promise<unknown>) => {
    settleDecision(key);
    setPanel(null);
    setStatus(null);
    try {
      await apply();
    } catch {
      restoreDecision(key);
      setStatus({ text: t('decisions.failed') });
      return;
    }
    moveFocus.current = true;
    setStatus({
      text: done,
      undo: undo && (() => {
        restoreDecision(key);
        setStatus(null);
        undo().then(
          () => setStatus({ text: t('decisions.undone') }),
          () => setStatus({ text: t('decisions.undoFailed') }),
        );
      }),
    });
  };

  const toggle = (key: string, type: DecisionPanel) =>
    setPanel((p) => (p?.key === key && p.type === type ? null : { key, type }));

  const api: DecisionApi = {
    me,
    members,
    assignableMembers,
    canEditTask,
    editAny: can['task.editAny'],
    update: (task, input) => updateTask.mutateAsync({ taskId: task.id, input }),
    decide: (task, accept) => decideReview.mutateAsync({ taskId: task.id, accept }),
    respond: (requestId, accept) => respond.mutateAsync({ requestId, accept }),
    markRead: (taskId) => markRead.mutateAsync(taskId),
    run,
    onOpenTask,
  };

  const go = (step: number) => {
    setPanel(null);
    setIndex(Math.max(0, Math.min(count - 1, current + step)));
  };
  // Raccourci seulement : Précédent et Suivant font la même chose.
  const swipe = {
    onTouchStart: (e: TouchEvent) => {
      const at = e.touches[0];
      touch.current = panel ? null : { x: at.clientX, y: at.clientY };
    },
    onTouchEnd: (e: TouchEvent) => {
      const from = touch.current;
      touch.current = null;
      if (!from) return;
      const dx = e.changedTouches[0].clientX - from.x;
      const dy = e.changedTouches[0].clientY - from.y;
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
    },
  };

  const shown = isMobile
    ? items.slice(current, current + 1)
    : expanded ? items : items.slice(0, DECISIONS_PREVIEW);
  const empty = !isLoading && count === 0;
  const step = 'w-11 h-11 rounded-lg flex items-center justify-center border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] disabled:opacity-30';

  return (
    <section className={CARD} aria-labelledby="apercu-decisions-title" data-guide-id="apercu-decisions">
      {empty ? (
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="apercu-decisions-title" className="flex items-center gap-2 text-sm text-[rgb(var(--color-text-secondary))]">
            <CircleCheckBig size={16} className="text-emerald-500" aria-hidden="true" />
            {t('decisions.empty')}
          </h2>
          {reviewEntry}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <h2 id="apercu-decisions-title" className={TITLE}>{t('decisions.title')}</h2>
            {count > 0 && <span className="px-2 py-0.5 rounded-full text-xs font-bold tabular-nums bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-secondary))]">{count}</span>}
            {reviewEntry}
          </div>
          <ul className="divide-y divide-[rgb(var(--color-border))]" {...(isMobile ? swipe : {})}>
            {shown.map((d) => (
              <ApercuDecisionRow
                key={d.key}
                decision={d}
                api={api}
                panel={panel?.key === d.key ? panel.type : null}
                onToggle={(type) => toggle(d.key, type)}
              />
            ))}
          </ul>
          {isMobile ? count > 1 && (
            <div className="mt-3 flex items-center justify-between gap-2">
              <button type="button" className={step} disabled={current === 0} aria-label={t('decisions.previous')} onClick={() => go(-1)}>
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <span className="text-xs font-semibold tabular-nums text-[rgb(var(--color-text-secondary))]" aria-live="polite">
                {t('decisions.position', { current: current + 1, total: count })}
              </span>
              <button type="button" className={step} disabled={current >= count - 1} aria-label={t('decisions.next')} onClick={() => go(1)}>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          ) : count > DECISIONS_PREVIEW && (
            <button type="button" className={`${BUTTON} mt-2 text-[rgb(var(--color-accent-text))] hover:bg-[rgb(var(--color-hover))]`} aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
              {expanded ? t('decisions.showLess') : t('decisions.showAll', { count })}
            </button>
          )}
        </>
      )}
      {/* Toujours monté : un lecteur d'écran n'annonce que ce qui CHANGE. */}
      <div ref={statusRef} tabIndex={-1} className={status ? 'mt-2 flex flex-wrap items-center gap-2 focus:outline-none' : 'sr-only'}>
        <p role="status" className="text-xs text-[rgb(var(--color-text-secondary))]">{status?.text}</p>
        {status?.undo && (
          <button type="button" className={SECONDARY} onClick={status.undo}>
            <Undo2 size={13} aria-hidden="true" /> {t('decisions.undo')}
          </button>
        )}
      </div>
    </section>
  );
};

export default ApercuDecisions;
