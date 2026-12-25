import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { ListChecks } from 'lucide-react';
import { CheckDot } from '@/components/mobile';
import TaskModal from '@/components/TaskModal';
import { formatLate } from '@/components/task-table/helpers';
import { useTasks } from '@/modules/tasks';
import { useTeamProjects, useTeamTasks, useUpdateTeamTask } from '@/modules/team-projects';
import { projectColorHex } from '@/components/organization/team-projects.helpers';
import { useActiveOrganization } from '@/modules/organizations';
import { useCompleteTodayItem, type TodayItem } from '@/modules/today';
import { NO_CATEGORY_COLOR } from '@/lib/category-colors';
import { formatDurationMinutes } from '@/lib/duration';
import { showUndoToast } from '@/lib/undo-toast';
import { useT } from '@/i18n/useT';
import { HomeCard, MoreRow, ROW_LINE } from './home-parts';

/** Au-delà, la carte devient la page Tâches : une dernière ligne y mène. */
const VISIBLE = 5;
/** Le temps de VOIR la coche se remplir avant que la ligne ne parte. */
const CHECK_MS = 220;

const HomeTasks: React.FC<{ items: TodayItem[] }> = ({ items }) => {
  const { t, tp } = useT('dashboard');
  const navigate = useNavigate();
  const { activeOrg } = useActiveOrganization();
  const { data: tasks = [] } = useTasks();
  const { data: teamTasks = [] } = useTeamTasks(activeOrg?.id);
  const { data: projects = [] } = useTeamProjects(activeOrg?.id);
  const complete = useCompleteTodayItem();
  const updateTeamTask = useUpdateTeamTask(activeOrg?.id ?? '');
  const [checking, setChecking] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  if (items.length === 0) return null;

  const finish = (item: TodayItem) => {
    setChecking(item.id);
    window.setTimeout(() => {
      setChecking((id) => (id === item.id ? null : id));
      complete(item);
      // Une tâche perso a déjà son annulation dans `useToggleTaskComplete`.
      if (item.source === 'team') {
        showUndoToast(t('today.completedToast', { name: item.name }), () => {
          updateTeamTask.mutate({ taskId: item.id, input: { completed: false } });
        });
      }
    }, CHECK_MS);
  };

  /** Durée, nom et couleur de la ligne : sa catégorie, ou le projet d'une tâche d'équipe qui n'en a pas. */
  const contextOf = (item: TodayItem) => {
    const teamTask = item.source === 'team' ? teamTasks.find((task) => task.id === item.id) : undefined;
    const minutes = (teamTask ?? tasks.find((task) => task.id === item.id))?.estimatedTime ?? 0;
    const project = projects.find((p) => p.id === teamTask?.projectId);
    return {
      text: [item.categoryName ?? project?.name, minutes > 0 ? formatDurationMinutes(minutes) : null].filter(Boolean).join(' · '),
      color: item.categoryColor ?? (project ? projectColorHex(project.color) : NO_CATEGORY_COLOR),
    };
  };

  const shown = items.slice(0, VISIBLE);
  const hidden = items.length - shown.length;

  return (
    <HomeCard>
      <ul className="py-1">
        {shown.map((item, index) => {
          const { text: context, color } = contextOf(item);
          return (
            <li key={`${item.source}-${item.id}`} className="flex items-center">
              <button
                type="button"
                onClick={() => finish(item)}
                aria-label={t('today.markDone', { name: item.name })}
                className="-ml-2.5 mr-1 flex size-11 shrink-0 items-center justify-center"
              >
                <CheckDot checked={checking === item.id} color={color} />
              </button>
              <button
                type="button"
                onClick={() => (item.source === 'personal' ? setOpenId(item.id) : navigate(item.href))}
                className={`flex min-h-[62px] w-full min-w-0 flex-1 flex-col justify-center py-2 pr-4 text-left ${index > 0 ? ROW_LINE : ''}`}
              >
                <span className="block w-full truncate text-body font-medium text-[rgb(var(--color-text-primary))]">{item.name}</span>
                <span className="mt-0.5 block w-full truncate text-label text-[rgb(var(--color-text-muted))]">
                  {item.overdue && <span className="text-[rgb(var(--color-danger-text))]">{formatLate(item.deadline)}</span>}
                  {item.overdue && context && ' · '}
                  {context}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <MoreRow label={tp('home.moreTasks', hidden)} icon={<ListChecks size={22} />} onClick={() => navigate('/tasks')} />
      )}
      <TaskModal isOpen={!!openId} task={tasks.find((task) => task.id === openId)} onClose={() => setOpenId(null)} />
    </HomeCard>
  );
};

export default HomeTasks;
