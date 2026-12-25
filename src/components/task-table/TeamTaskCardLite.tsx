// ═══════════════════════════════════════════════════════════════════
// TeamTaskCardLite — carte mobile pour une tâche d'équipe fusionnée dans la
// liste perso (VirtualizedTaskList). Même jeu d'actions restreint que
// TeamTaskRowLite (bascule complété + ouverture de TeamTaskModal) — pas de
// swipe, pas d'actions perso (favoris, dupliquer, partager…).
// ═══════════════════════════════════════════════════════════════════
import React from 'react';
import { UsersRound } from 'lucide-react';
import { CheckDot } from '@/components/mobile';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { isTaskOverdue, projectColor, projectColorHex, formatDuration, taskDisplayStatus } from '@/components/organization/team-projects.helpers';
import { priorityWordsOf } from '@/components/organization/priority-words';
import { formatDeadlineSmart, formatLate } from './helpers';
import { sectionOf } from './mobile-sections';
import { useT } from '@/i18n/useT';

interface TeamTaskCardLiteProps {
  task: TeamTask;
  project: TeamProject | undefined;
  onToggleComplete: (task: TeamTask) => void;
  onEdit: (task: TeamTask) => void;
  /** « 1 · Critique » au lieu de « P1 » (onglet Tâches du mode entreprise). */
  priorityInWords?: boolean;
  /** Cf. `TaskCard`. */
  sectioned?: boolean;
  separated?: boolean;
}

/** L'échéance telle que la ligne la dit : rien si le titre de sa section la porte déjà. */
function deadlineLabel(deadline: string | undefined, overdue: boolean, sectioned: boolean): string | null {
  if (!deadline) return null;
  if (overdue) return formatLate(deadline, sectioned);
  const section = sectioned ? sectionOf(deadline) : null;
  return section && section !== 'later' ? null : formatDeadlineSmart(deadline);
}

const TeamTaskCardLiteInner = React.forwardRef<HTMLDivElement, TeamTaskCardLiteProps>(
  ({ task, project, onToggleComplete, onEdit, priorityInWords = false, sectioned = false, separated = false }, ref) => {
    const { t } = useT('tasks');
    const { t: tOrg } = useT('org');
    const overdue = isTaskOverdue(task);
    const color = project ? projectColor(project.color) : projectColor('blue');
    const status = taskDisplayStatus(task);
    const when = deadlineLabel(task.deadline, overdue, sectioned);
    const minutes = task.estimatedTime ?? 0;

    return (
      <div
        ref={ref}
        data-testid="team-task-card"
        // Une tâche d'équipe est une ligne comme les autres (maquette 88) : seul
        // le nom de son projet la distingue. ❌ Ni fond teinté ni barre de couleur.
        className="relative -mx-gutter flex min-h-[62px] cursor-pointer items-stretch pl-gutter"
        onClick={() => onEdit(task)}
      >

        <button
          onClick={(e) => { e.stopPropagation(); onToggleComplete(task); }}
          className="-ml-2.5 mr-1 flex w-11 shrink-0 items-center justify-center"
          aria-label={t('team.completeAria', { name: task.name })}
          aria-pressed={task.completed}
        >
          <CheckDot checked={task.completed} color={project && projectColorHex(project.color)} />
        </button>

        <div className={`flex min-w-0 flex-1 flex-col justify-center gap-0.5 py-2 pr-gutter ${separated ? 'border-t border-[rgb(var(--color-border-muted))]' : ''}`}>
          <p className={`text-body font-medium leading-snug line-clamp-2 text-[rgb(var(--color-text-primary))] ${task.completed ? 'line-through' : ''}`}>
            {task.name}
          </p>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-label text-[rgb(var(--color-text-muted))]">
            {when && (
              <>
                <span className={overdue ? 'text-[rgb(var(--color-danger-text))]' : undefined}>{when}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {/* Le projet se dit comme une catégorie : point de la couleur du
                projet + nom. L'icône « équipe » reste, en 10 px, parce que
                c'est ELLE qui distingue un projet d'une catégorie perso. */}
            <span className="inline-flex min-w-0 items-center gap-1 shrink-0">
              <UsersRound size={14} aria-hidden="true" />
              <span className={`size-2 shrink-0 rounded-full ${color.dot}`} aria-hidden="true" />
              <span className="truncate">{project?.name ?? t('team.badge')}</span>
            </span>
            {minutes > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatDuration(minutes)}</span>
              </>
            )}
            {priorityInWords && task.priority > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{priorityWordsOf(task.priority)}</span>
              </>
            )}
            {/* ⚠️ Le statut d'équipe (« À faire », « En cours »…) a quitté la
                ligne : il ne se lit que dans `TeamTaskModal`, où on le change.
                Sur une liste, il ajoutait un quatrième signal coloré à une
                ligne qui en portait déjà trois. Le libellé reste accessible,
                il n'est plus dessiné. */}
            <span className="sr-only">{tOrg(status.labelKey as Parameters<typeof tOrg>[0])}</span>
          </div>
        </div>

      </div>
    );
  },
);
TeamTaskCardLiteInner.displayName = 'TeamTaskCardLite';

export const TeamTaskCardLite = React.memo(TeamTaskCardLiteInner);
