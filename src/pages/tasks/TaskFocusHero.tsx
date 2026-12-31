import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { Check } from 'lucide-react';
import RescheduleAllMenu from '@/components/task-table/RescheduleAllMenu';
import { formatDeadlineSmart, formatLate, isTaskOverdue } from '@/components/task-table/helpers';
import { haptic } from '@/components/mobile';
import { useCategories } from '@/modules/categories';
import { useActiveOrganization } from '@/modules/organizations';
import { useToggleTaskComplete, useUpdateTask, type Task } from '@/modules/tasks';
import { useUpdateTeamTask } from '@/modules/team-projects';
import type { TodayItem } from '@/modules/today';
import { formatDurationMinutes } from '@/lib/duration';
import { showUndoToast } from '@/lib/undo-toast';
import { useT } from '@/i18n/useT';
import type { Focus } from './useFocusTask';

const BUTTON = 'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-6 text-body font-semibold';
const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

interface BlockProps {
  name: string;
  deadline: string | null | undefined;
  context: (string | null | undefined)[];
  busy: boolean;
  onOpen: () => void;
  onFinish: () => void;
  children?: React.ReactNode;
}

const FocusBlock: React.FC<BlockProps> = ({ name, deadline, context, busy, onOpen, onFinish, children }) => {
  const { t } = useT('tasks');
  const day = deadline ?? undefined;
  const when = isTaskOverdue(day, false) ? formatLate(day) : day ? formatDeadlineSmart(day) : t('card.noDeadline');
  const details = context.filter(Boolean).join(' · ');
  return (
    <section aria-label={t('focus.title')} className="m-on-tone pb-6 pt-2 md:hidden" data-testid="task-focus">
      <p className="text-body font-medium">{capital(when)}</p>
      <h2 className="m-headline mt-1.5">
        <button type="button" data-press="none" onClick={onOpen} className="w-full text-left line-clamp-3">{name}</button>
      </h2>
      {details && <p className="mt-2 text-body">{details}</p>}
      <div className="mt-5 flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => { haptic(12); onFinish(); }}
          aria-label={t('focus.finishAria', { name })}
          className={`${BUTTON} bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-background))]`}
        >
          <Check size={20} strokeWidth={2.6} aria-hidden="true" />
          {t('focus.finish')}
        </button>
        {children}
      </div>
    </section>
  );
};

const PersonalFocus: React.FC<{ task: Task; onOpen: (id: string) => void }> = ({ task, onOpen }) => {
  const { t } = useT('tasks');
  const { data: categories = [] } = useCategories();
  const toggle = useToggleTaskComplete();
  const update = useUpdateTask();
  // La tâche dont on attend la bascule : un double appui la rouvrirait.
  const [finishing, setFinishing] = useState<string | null>(null);
  return (
    <FocusBlock
      name={task.name}
      deadline={task.deadline}
      context={[
        categories.find((category) => category.id === task.category)?.name,
        task.estimatedTime > 0 ? formatDurationMinutes(task.estimatedTime) : null,
      ]}
      busy={finishing === task.id}
      onOpen={() => onOpen(task.id)}
      onFinish={() => { setFinishing(task.id); toggle.mutate(task.id, { onSettled: () => setFinishing(null) }); }}
    >
      <RescheduleAllMenu
        label={t('snooze.menu')}
        title={t('snooze.menu')}
        align="start"
        onSnoozeAll={(deadline) => update.mutate({ id: task.id, updates: { deadline } })}
        className={`${BUTTON} bg-[rgb(var(--color-chip-bg))]`}
      />
    </FocusBlock>
  );
};

/** Tâche d'équipe : son échéance se décide dans l'espace entreprise, pas de report ici. */
const TeamFocus: React.FC<{ item: TodayItem }> = ({ item }) => {
  const { t } = useT('errors');
  const navigate = useNavigate();
  const { activeOrg } = useActiveOrganization();
  const update = useUpdateTeamTask(activeOrg?.id ?? '');
  return (
    <FocusBlock
      name={item.name}
      deadline={item.deadline}
      context={[item.contextLabel, item.categoryName]}
      busy={update.isPending}
      onOpen={() => navigate(item.href)}
      onFinish={() => update.mutate({ taskId: item.id, input: { completed: true } }, {
        // Une tâche perso a déjà son annulation dans `useToggleTaskComplete`.
        onSuccess: () => showUndoToast(t('success.taskValidated'), () => update.mutate({ taskId: item.id, input: { completed: false } })),
      })}
    />
  );
};

/**
 * La première chose à faire, en grand (maquette 393). La terminer ou la
 * reporter fait monter la suivante. Téléphone seulement.
 */
const TaskFocusHero: React.FC<{ focus: Focus | null; onOpen: (id: string) => void }> = ({ focus, onOpen }) => {
  if (!focus) return null;
  return focus.source === 'team' ? <TeamFocus item={focus.item} /> : <PersonalFocus task={focus.task} onOpen={onOpen} />;
};

export default TaskFocusHero;
