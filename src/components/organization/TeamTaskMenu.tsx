// « … » de la fiche : suivre la tâche (mig. 162, écrit tout de suite) et la supprimer.
import { Bell, BellOff, MoreHorizontal, Trash2 } from 'lucide-react';
import { useMyFollows, useToggleFollow, type TeamTask } from '@/modules/team-projects';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useT } from '@/i18n/useT';

interface TeamTaskMenuProps {
  orgId: string;
  task: TeamTask;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Absent : l'écran d'origine ne sait pas supprimer. */
  onDelete?: () => void;
  /** Droit manquant, dit sous l'entrée grisée. */
  deleteReason?: string;
}

const ITEM = 'min-h-11 md:min-h-9 gap-2 rounded-lg px-2.5 text-sm cursor-pointer';

const TeamTaskMenu = ({ orgId, task, open, onOpenChange, onDelete, deleteReason }: TeamTaskMenuProps) => {
  const { t } = useT('org');
  const { data: follows } = useMyFollows(orgId);
  const toggle = useToggleFollow(orgId);
  const followed = follows?.taskIds.includes(task.id) ?? false;
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-guide-id="task-detail-followers"
          aria-label={t('teamCategory.moreActions', { name: task.name })}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] transition-colors hover:bg-[rgb(var(--color-hover))]"
        >
          <MoreHorizontal size={20} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      {/* Au-dessus de la fiche, montée à z-[9999]. */}
      <DropdownMenuContent align="end" className="z-[10000] max-w-72 rounded-xl p-1.5 shadow-lg">
        <DropdownMenuItem className={ITEM} onSelect={() => toggle.mutate({ target: 'task', id: task.id, follow: !followed })}>
          {followed ? <BellOff size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}
          {t(followed ? 'follow.unfollowTask' : 'follow.followTask')}
        </DropdownMenuItem>
        {onDelete && (
          <DropdownMenuItem className={`${ITEM} text-red-700 dark:text-red-400`} disabled={!!deleteReason} onSelect={onDelete}>
            <Trash2 size={16} aria-hidden="true" />
            <span>
              {t('common.deleteAction')}
              {deleteReason && <span className="block text-xs">{deleteReason}</span>}
            </span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default TeamTaskMenu;
