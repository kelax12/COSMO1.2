// Menu ⋯ d'une ligne du portefeuille.

import {
  MoreHorizontal, ExternalLink, Settings2, Copy, LayoutTemplate, Archive, ArchiveRestore,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import type { TeamProject } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import { SAVE_AS_TEMPLATE_ENABLED } from './projectTemplatesFlag';

/** Mêmes entrées que le menu de la carte projet (vue liste). */
export interface PortfolioRowActions {
  canEdit: (project: TeamProject) => boolean;
  /** `project.edit` : seul ce droit change le responsable. */
  canChangeOwner: boolean;
  canCreate: boolean;
  canArchive: boolean;
  onEdit: (project: TeamProject) => void;
  onDuplicate: (project: TeamProject) => void;
  onSaveTemplate: (project: TeamProject) => void;
  onArchive: (project: TeamProject) => void;
  onRestore: (project: TeamProject) => void;
}

interface ProjectRowMenuProps {
  project: TeamProject;
  rowActions?: PortfolioRowActions;
  onOpenProject: (projectId: string) => void;
}

const ProjectRowMenu = ({ project, rowActions, onOpenProject }: ProjectRowMenuProps) => {
  const { t } = useT('org');
  const { t: pf } = useT('portfolio');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('project.actionsAria', { name: project.name })}
        className="w-11 h-11 md:w-8 md:h-8 rounded-lg inline-flex items-center justify-center text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onClick={() => onOpenProject(project.id)}>
          <ExternalLink size={14} aria-hidden="true" /> {pf('actions.open')}
        </DropdownMenuItem>
        {rowActions?.canEdit(project) && (
          <DropdownMenuItem onClick={() => rowActions.onEdit(project)}>
            <Settings2 size={14} aria-hidden="true" /> {pf('actions.edit')}
          </DropdownMenuItem>
        )}
        {rowActions?.canCreate && !project.archivedAt && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => rowActions.onDuplicate(project)}>
              <Copy size={14} aria-hidden="true" /> {pf('actions.duplicate')}
            </DropdownMenuItem>
            {SAVE_AS_TEMPLATE_ENABLED && (
              <DropdownMenuItem onClick={() => rowActions.onSaveTemplate(project)}>
                <LayoutTemplate size={14} aria-hidden="true" /> {pf('actions.saveTemplate')}
              </DropdownMenuItem>
            )}
          </>
        )}
        {rowActions?.canArchive && (
          <>
            <DropdownMenuSeparator />
            {project.archivedAt ? (
              <DropdownMenuItem onClick={() => rowActions.onRestore(project)}>
                <ArchiveRestore size={14} aria-hidden="true" /> {t('project.restore')}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => rowActions.onArchive(project)}>
                <Archive size={14} aria-hidden="true" /> {t('project.archive')}
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ProjectRowMenu;
