// Actions de la fiche projet : « Faire le point », suivre, et le menu « … ».

import {
  Settings2, Copy, LayoutTemplate, Archive, ArchiveRestore, Bell, BellOff, ClipboardCheck, MoreHorizontal,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useMyFollows, useToggleFollow, type TeamProject } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import { SAVE_AS_TEMPLATE_ENABLED } from './projectTemplatesFlag';

// « Dupliquer » masqué, en attendant de décider s'il reste.
const DUPLICATE_ENABLED = false;

const HAS_CREATE_ACTIONS = DUPLICATE_ENABLED || SAVE_AS_TEMPLATE_ENABLED;

const actionBtn =
  'inline-flex items-center gap-1.5 h-11 md:h-9 px-3 rounded-lg text-sm font-medium border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]';

export interface ProjectHeaderActionsProps {
  project: TeamProject;
  canEdit: boolean;
  canArchive: boolean;
  canCreateProject: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
  onSaveTemplate: () => void;
  onArchive: () => void;
  onRestore: () => void;
  /** Absent sans le droit de faire le point, ou si le formulaire est déjà à l'écran. */
  onCheckin?: () => void;
}

const ProjectHeaderActions = ({
  project, canEdit, canArchive, canCreateProject,
  onEdit, onDuplicate, onSaveTemplate, onArchive, onRestore, onCheckin,
}: ProjectHeaderActionsProps) => {
  const { t } = useT('org');
  const { t: pf } = useT('portfolio');
  const { data: follows } = useMyFollows(project.orgId);
  const toggleFollow = useToggleFollow(project.orgId);
  const followed = follows?.projectIds.includes(project.id) ?? false;
  const archived = !!project.archivedAt;
  const editable = canEdit && !archived;
  const creatable = canCreateProject && !archived;
  const hasMenu = canArchive || editable || (creatable && HAS_CREATE_ACTIONS);

  return (
    // Téléphone : rangée à part, sinon les boutons recouvrent le nom du projet.
    <div className="flex items-center gap-2 flex-wrap max-md:basis-full">
      {onCheckin && (
        <button type="button" onClick={onCheckin} className="inline-flex items-center gap-1.5 h-11 md:h-9 px-3 rounded-lg text-sm font-semibold bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))] focus-visible:ring-offset-2">
          <ClipboardCheck size={14} aria-hidden="true" /> {pf('attention.checkinAction')}
        </button>
      )}
      <button
        type="button"
        aria-pressed={followed}
        data-guide-id="project-follow"
        onClick={() => toggleFollow.mutate({ target: 'project', id: project.id, follow: !followed })}
        className={actionBtn}
      >
        {followed ? <BellOff size={14} aria-hidden="true" /> : <Bell size={14} aria-hidden="true" />}
        {t(followed ? 'follow.unfollow' : 'follow.follow')}
      </button>
      {hasMenu && (
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={t('project.actionsAria', { name: project.name })} className={`${actionBtn} w-11 md:w-9 justify-center !px-0`}>
            <MoreHorizontal size={16} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {editable && (
              <DropdownMenuItem onClick={onEdit}>
                <Settings2 size={14} aria-hidden="true" /> {pf('actions.edit')}
              </DropdownMenuItem>
            )}
            {creatable && DUPLICATE_ENABLED && (
              <DropdownMenuItem onClick={onDuplicate}>
                <Copy size={14} aria-hidden="true" /> {pf('actions.duplicate')}
              </DropdownMenuItem>
            )}
            {creatable && SAVE_AS_TEMPLATE_ENABLED && (
              <DropdownMenuItem onClick={onSaveTemplate}>
                <LayoutTemplate size={14} aria-hidden="true" /> {pf('actions.saveTemplate')}
              </DropdownMenuItem>
            )}
            {canArchive && (
              <>
                {editable && <DropdownMenuSeparator />}
                {archived ? (
                  <DropdownMenuItem onClick={onRestore}>
                    <ArchiveRestore size={14} aria-hidden="true" /> {t('project.restore')}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={onArchive}>
                    <Archive size={14} aria-hidden="true" /> {t('project.archive')}
                  </DropdownMenuItem>
                )}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
};

export default ProjectHeaderActions;
