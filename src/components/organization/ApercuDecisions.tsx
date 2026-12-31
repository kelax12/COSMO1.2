// « À décider » : toujours en tête de l'Aperçu, pleine largeur, hors de la
// grille de widgets (ni déplaçable ni retirable). Chaque ligne se traite sur
// place avec les mutations et les droits de l'app ; la fiche s'ouvre au titre.
// Sur mobile, une décision à la fois.
import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { ChevronLeft, ChevronRight, Undo2 } from 'lucide-react';
import { useDecideTeamTaskReview, useUpdateTeamTask, type TeamTask } from '@/modules/team-projects';
import {
  useMarkTaskNotificationsRead,
  useRespondJoinRequest,
  type OrgMember,
} from '@/modules/organizations';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import { useT } from '@/i18n/useT';
import { DECISIONS_PREVIEW } from './apercu-decisions';
import { BUTTON, SECONDARY } from './apercu-decisions.styles';
import WeeklyReviewEntry from './WeeklyReviewEntry';
import { WEEKLY_REVIEW_ENABLED } from './weekly-review.links';
import ApercuDecisionRow, { type DecisionApi, type DecisionPanel } from './ApercuDecisionRow';
import { restoreDecision, settleDecision, useApercuDecisions } from './apercu-decisions.hooks';
import { useDecisionsHeadline } from './apercu-headline';
import { CARD } from './MyWorkCards';
import { LoadFailed } from './OrgPagePrimitives';

/** Distance horizontale à partir de laquelle un glissement change de décision. */
const SWIPE_PX = 50;

/** Des décisions attendent encore sous celle qu'on lit : leur papier dépasse. */
const stackClass = (isMobile: boolean, left: number) => (isMobile && left > 1 ? 'm-stack mt-4' : 'max-md:mt-4');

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
  const reviewEntry = WEEKLY_REVIEW_ENABLED && members.some((m) => m.userId === me && m.role === 'admin')
    && <WeeklyReviewEntry orgId={orgId} userId={me} />;
  const decisions = useApercuDecisions(orgId, currentUserId);
  const { items, count, isEmpty: empty } = decisions;
  const { headline, today } = useDecisionsHeadline(decisions);
  const updateTask = useUpdateTeamTask(orgId);
  const decideReview = useDecideTeamTaskReview(orgId);
  const respond = useRespondJoinRequest();
  const markRead = useMarkTaskNotificationsRead(orgId);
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
    members,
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
      // Une fenêtre ouverte par une ligne vit hors de la liste, mais React lui remonte ses gestes.
      touch.current = panel || !e.currentTarget.contains(e.target as Node) ? null : { x: at.clientX, y: at.clientY };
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
  const step = 'w-11 h-11 rounded-lg flex items-center justify-center md:border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] disabled:opacity-30';

  // Sur grand écran, le titre de la page dit déjà le nombre.
  const heading = (
    <div className={reviewEntry ? 'flex flex-wrap items-center gap-2' : 'md:hidden'}>
      <h2 id="apercu-decisions-title" className="m-headline md:sr-only text-[rgb(var(--color-text-primary))]">
        {headline}
        <span className="block mt-1.5 font-sans text-body font-medium tracking-normal text-[rgb(var(--color-text-muted))]">{today}</span>
      </h2>
      {reviewEntry}
    </div>
  );

  return (
    <section className={`m-on-tone max-md:pb-6 ${empty && !status ? '' : CARD}`} aria-labelledby="apercu-decisions-title" data-guide-id="apercu-decisions">
      {heading}
      <LoadFailed when={decisions.isError} message={t('decisions.loadFailed')} onRetry={decisions.retry} className="py-2" />
      {!empty && (
        <>
          {/* Téléphone : la décision en cours est du papier, les suivantes dépassent dessous. */}
          <div className={stackClass(isMobile, count - current)}>
          <ul className="m-paper max-md:rounded-[1.5rem] max-md:p-5 divide-y divide-[rgb(var(--color-border-muted))]" {...(isMobile ? swipe : {})}>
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
          </div>
          {isMobile ? count > 1 && (
            <div className="mt-1 flex items-center justify-center gap-3">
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
