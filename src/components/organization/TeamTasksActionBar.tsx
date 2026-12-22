// ═══════════════════════════════════════════════════════════════════
// Barre basse de l'onglet Tâches : dès qu'une tâche est cochée
//
// Reporter, réassigner, changer le statut, puis « Plus ». Les choix se déplient
// DANS la barre, sans menu qui recouvre la liste. Elle est `sticky` et rendue
// APRÈS la liste : en bas de page, elle ne cache jamais la dernière ligne.
// ═══════════════════════════════════════════════════════════════════

import { Suspense, useState, type ReactNode } from 'react';
import { CalendarClock, CircleDot, MoreHorizontal, UserPlus, X } from 'lucide-react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { DateCalendarPanel } from '@/components/ui/date-picker';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import { STATUS_ORDER, STATUS_META, PRIORITY_META, projectColor } from './team-projects.helpers';
import { priorityWordsOf } from './priority-words';
import MemberAvatar from './MemberAvatar';
import type { TeamTasksBulk } from './use-team-tasks-bulk';
import { useTeamTaskActions } from './use-team-task-actions';

const TeamBulkAddToListDialog = lazyWithRetry(() => import('./TeamBulkAddToListDialog'), ['org', 'orgAdmin', 'overlays', 'portfolio', 'tasks']);

type Panel = 'deadline' | 'assign' | 'status' | 'more';

interface TeamTasksActionBarProps {
  orgId: string;
  bulk: TeamTasksBulk;
  members: OrgMember[];
  /** Projets actifs, cibles d'un déplacement. */
  projects: TeamProject[];
}

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]';
const action = `inline-flex items-center justify-center gap-1.5 min-h-11 md:min-h-9 px-2.5 rounded-xl text-sm font-medium text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] aria-expanded:bg-[rgb(var(--color-hover))] disabled:opacity-50 ${focus}`;
const choice = `inline-flex items-center gap-1.5 min-h-11 md:min-h-9 px-3 rounded-full border border-[rgb(var(--color-border))] text-sm text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] disabled:opacity-50 ${focus}`;

const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
    <span className="basis-full text-xs font-semibold text-[rgb(var(--color-text-muted))]">{label}</span>
    {children}
  </div>
);

const TeamTasksActionBar = ({ orgId, bulk, members, projects }: TeamTasksActionBarProps) => {
  const { t } = useT('portfolio');
  const { t: org, tp } = useT('org');
  const actions = useTeamTaskActions(orgId, bulk);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const count = bulk.selectedTasks.length;
  const assignable = members.filter((m) => bulk.canAssign(m.userId));
  const off = count === 0 || actions.pending;

  const run = (gesture: Promise<unknown>) => {
    setPanel(null);
    void gesture;
  };
  const toggle = (next: Panel) => {
    actions.clearReport();
    setPanel((current) => (current === next ? null : next));
  };
  const opener = (id: Panel, label: string, icon: ReactNode) => (
    <button type="button" className={action} disabled={off} aria-expanded={panel === id} onClick={() => toggle(id)}>
      <span className="hidden sm:inline-flex" aria-hidden="true">{icon}</span>
      {label}
    </button>
  );

  return (
    <div
      role="toolbar"
      aria-label={t('lot7Tasks.barAria')}
      onKeyDown={(e) => { if (e.key === 'Escape') setPanel(null); }}
      className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] md:bottom-4 z-30 mx-auto w-full max-w-2xl rounded-2xl border border-[rgb(var(--color-border-strong))] bg-[rgb(var(--color-surface))] shadow-xl"
    >
      {panel && count > 0 && (
        <div className="max-h-[50vh] overflow-y-auto border-b border-[rgb(var(--color-border))] p-3 space-y-3">
          {panel === 'deadline' && (
            <div className="mx-auto w-fit max-w-full">
              <DateCalendarPanel value="" allowClear={false} onSelect={(d) => run(actions.setDeadline(d))} />
              <button type="button" className={`${choice} mt-2`} onClick={() => run(actions.setDeadline(''))}>
                {t('lot7Tasks.clearDeadline')}
              </button>
            </div>
          )}
          {panel === 'assign' && (
            <Group label={t('lot7Tasks.assignHint')}>
              {assignable.map((m) => (
                <button key={m.userId} type="button" className={choice} onClick={() => run(actions.assign(m.userId))}>
                  <MemberAvatar avatar={m.avatar} name={m.displayName} size={20} />
                  {m.displayName}
                </button>
              ))}
              <button type="button" className={choice} onClick={() => run(actions.assign(null))}>
                {t('lot7Tasks.unassignAll')}
              </button>
            </Group>
          )}
          {panel === 'status' && (
            <Group label={t('lot7Tasks.status')}>
              {STATUS_ORDER.map((s) => (
                <button key={s} type="button" className={choice} onClick={() => run(actions.setStatus(s))}>
                  <span className={`w-2 h-2 rounded-full ${STATUS_META[s].dot}`} aria-hidden="true" />
                  {org(STATUS_META[s].labelKey as Parameters<typeof org>[0])}
                </button>
              ))}
            </Group>
          )}
          {panel === 'more' && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {bulk.selectedTasks.some((x) => !x.completed) && (
                  <button type="button" className={choice} onClick={() => run(actions.setCompleted(true))}>{org('projects.bulkDone')}</button>
                )}
                {bulk.selectedTasks.some((x) => x.completed) && (
                  <button type="button" className={choice} onClick={() => run(actions.setCompleted(false))}>{org('projects.bulkReopen')}</button>
                )}
                <button type="button" className={choice} onClick={() => setListOpen(true)}>{org('teamLists.addToListShort')}</button>
                <button type="button" className={`${choice} !text-[rgb(var(--color-danger-text))]`} onClick={() => run(actions.remove())}>
                  {org('projects.bulkDelete')}
                </button>
              </div>
              <Group label={t('lot7Tasks.priority')}>
                {[1, 2, 3, 4, 5].map((p) => (
                  <button key={p} type="button" className={choice} onClick={() => run(actions.setPriority(p))}>
                    <span className={`w-2 h-2 rounded-full ${PRIORITY_META[p].dot}`} aria-hidden="true" />
                    {priorityWordsOf(p)}
                  </button>
                ))}
              </Group>
              {projects.length > 1 && (
                <Group label={t('lot7Tasks.moveTo')}>
                  {projects.map((p) => (
                    <button key={p.id} type="button" className={choice} onClick={() => run(actions.move(p.id))}>
                      <span className={`w-2 h-2 rounded-full ${projectColor(p.color).dot}`} aria-hidden="true" />
                      {p.name}
                    </button>
                  ))}
                </Group>
              )}
            </>
          )}
        </div>
      )}

      {actions.report && <p className="px-3 pt-2 text-xs text-[rgb(var(--color-danger-text))]">{actions.report}</p>}

      <div className="flex flex-wrap items-center gap-0.5 p-1.5">
        <span aria-live="polite" className="mr-auto px-2 text-sm font-semibold tabular-nums text-[rgb(var(--color-text-primary))]">
          {count > 0 ? tp('projects.selected', count) : org('projects.selectHint')}
        </span>
        {opener('deadline', t('lot7Tasks.postpone'), <CalendarClock size={15} />)}
        {opener('assign', t('lot7Tasks.reassign'), <UserPlus size={15} />)}
        {opener('status', t('lot7Tasks.status'), <CircleDot size={15} />)}
        {opener('more', t('lot7Tasks.more'), <MoreHorizontal size={15} />)}
        <button type="button" className={`${action} min-w-11 md:min-w-9`} aria-label={org('projects.selectExit')} title={org('projects.selectExit')} onClick={bulk.exitSelectMode}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {listOpen && (
        <Suspense fallback={null}>
          <TeamBulkAddToListDialog orgId={orgId} taskIds={bulk.selectedTasks.map((x) => x.id)} onClose={() => setListOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};

export default TeamTasksActionBar;
