import { Check, Trash2, CalendarClock, AlignLeft } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import type { OrgMember } from '@/modules/organizations';
import type { TeamTask } from '@/modules/team-projects';
import { PRIORITY_META, isTaskOverdue, taskDisplayStatus, priorityLabelOf } from './team-projects.helpers';
import AssigneesPicker from './AssigneesPicker';
import { useT } from '@/i18n/useT';
import { usePermissionHints } from './permission-hints';
import CheckDot from '@/components/mobile/CheckDot';
import { useIsMobile } from '@/lib/hooks/use-mobile';

interface TeamTaskRowProps {
  task: TeamTask;
  members: OrgMember[];
  onToggleComplete: (task: TeamTask) => void;
  onReassign: (task: TeamTask, assigneeIds: string[]) => void;
  onDelete: (task: TeamTask) => void;
  /** Ouvre le modal d'édition complète. */
  onOpen: (task: TeamTask) => void;
  /** Mode sélection actif : la ligne affiche une case à cocher. */
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (task: TeamTask) => void;
}

/** Ligne de tâche d'équipe : complétion, nom, priorité, deadline, assigné, suppression. */
const TeamTaskRow = ({
  task, members, onToggleComplete, onReassign, onDelete, onOpen,
  selectable = false, selected = false, onToggleSelect,
}: TeamTaskRowProps) => {
  // Portée d'assignation : la ligne ne connaît que sa tâche, et `task.orgId`
  // suffit — le hook résout l'utilisateur courant lui-même.
  const { canAssign, taskEditReason, taskDeleteReason } = usePermissionHints(task.orgId);
  // Grisés ET expliqués, jamais proposés puis refusés par le serveur.
  const editReason = taskEditReason(task);
  const deleteReason = taskDeleteReason(task);
  const { t } = useT('org');
  const isMobile = useIsMobile();
  const deadlineDate = task.deadline ? parseISO(task.deadline) : null;
  const overdue = isTaskOverdue(task);
  const priority = PRIORITY_META[task.priority] ?? PRIORITY_META[3];
  const status = taskDisplayStatus(task);
  const rowPad = 'py-2.5 px-3 gap-3';

  return (
    <div
      className={`flex items-center ${rowPad} max-md:min-h-[56px] max-md:px-0 rounded-xl transition-colors group ${
        selected ? 'bg-[rgb(var(--color-accent)/0.1)]' : 'hover:bg-[rgb(var(--color-hover))]'
      }`}
    >
      {/* Case de sélection — n'apparaît qu'en mode sélection, pour ne pas
          alourdir la ligne le reste du temps. */}
      {selectable && (
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect?.(task)}
          aria-label={task.name}
          className="w-4 h-4 shrink-0 accent-[rgb(var(--color-accent))] cursor-pointer"
        />
      )}
      {/* Complétion */}
      <button
        type="button"
        onClick={() => onToggleComplete(task)}
        disabled={!!editReason}
        title={editReason}
        aria-label={task.completed ? t('projects.markIncomplete') : t('projects.markComplete')}
        aria-pressed={task.completed}
        className={`disabled:opacity-50 disabled:cursor-not-allowed w-6 h-6 max-md:-mx-2 max-md:size-11 max-md:!border-0 max-md:!bg-transparent rounded-md border flex items-center justify-center shrink-0 transition-colors ${
          task.completed
            ? 'bg-indigo-600 border-indigo-600 text-white'
            : 'border-[rgb(var(--color-border))] hover:border-indigo-500'
        }`}
      >
        {isMobile ? <CheckDot checked={task.completed} /> : task.completed && <Check size={13} aria-hidden="true" />}
      </button>

      {/* Priorité */}
      <span
        className={`max-md:hidden w-1.5 h-1.5 rounded-full shrink-0 ${priority.dot}`}
        aria-label={priorityLabelOf(task.priority)}
        title={priorityLabelOf(task.priority)}
      />

      {/* Nom + deadline — clic = édition complète */}
      <button
        type="button"
        onClick={() => onOpen(task)}
        className="flex-1 min-w-0 min-h-8 flex flex-col justify-center text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 rounded-md"
        aria-label={t('projects.editTaskAria', { name: task.name })}
      >
        <span className={`block text-sm max-md:text-body max-md:font-medium max-md:whitespace-normal max-md:line-clamp-2 truncate ${task.completed ? 'line-through text-[rgb(var(--color-text-muted))]' : 'text-[rgb(var(--color-text-primary))]'}`}>
          {task.name}
          {task.description?.trim() && (
            <AlignLeft
              size={12}
              className="inline-block ml-1.5 align-[-1px] text-[rgb(var(--color-text-muted))]"
              aria-label={t('taskModal.hasDescription')}
            />
          )}
        </span>
        {deadlineDate && (
          <span className={`text-xs inline-flex items-center gap-1 ${overdue ? 'text-red-500' : 'text-[rgb(var(--color-text-muted))]'}`}>
            <CalendarClock size={11} aria-hidden="true" />
            {overdue
              ? t('projects.deadlineOverdue', {
                  date: format(deadlineDate, 'd MMM', { locale: getDateLocale() }),
                })
              : format(deadlineDate, 'd MMM', { locale: getDateLocale() })}
          </span>
        )}
      </button>

      {/* Statut de flux — pastille + libellé, dérivé de assigneeIds quand
          personne n'est dessus (« Non attribué »). */}
      <span
        className="hidden sm:inline-flex items-center gap-1.5 text-xs shrink-0"
        style={{ color: 'rgb(var(--color-text-muted))' }}
        title={t(status.labelKey as Parameters<typeof t>[0])}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${status.dot}`} aria-hidden="true" />
        {t(status.labelKey as Parameters<typeof t>[0])}
      </span>

      {/* Assignés (multi) — « + » d'ajout révélé au survol de la ligne */}
      <AssigneesPicker
        members={members}
        value={task.assigneeIds}
        onChange={(ids) => onReassign(task, ids)}
        canAssign={editReason ? () => false : canAssign}
        revealAddOnHover
      />

      {/* Supprimer — absent sans le droit : un bouton qui échoue est pire. */}
      <button
        type="button"
        onClick={() => onDelete(task)}
        disabled={!!deleteReason}
        title={deleteReason}
        aria-label={t('projects.deleteTaskAria', { name: task.name })}
        className="disabled:cursor-not-allowed disabled:hover:text-[rgb(var(--color-text-muted))] disabled:hover:bg-transparent w-8 h-8 rounded-lg flex items-center justify-center text-[rgb(var(--color-text-muted))] max-md:hidden hover:text-red-500 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all"
      >
        <Trash2 size={15} aria-hidden="true" />
      </button>
    </div>
  );
};

export default TeamTaskRow;
