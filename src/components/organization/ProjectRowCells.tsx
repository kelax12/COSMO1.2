// Cellules d'une ligne du portefeuille.

import { format, parseISO } from 'date-fns';
import { ChevronDown } from 'lucide-react';
import { getDateLocale } from '@/i18n/format';
import type { OrgTeam } from '@/modules/org-teams';
import type { TeamProject } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import MemberAvatar from './MemberAvatar';
import { projectColor } from './team-projects.helpers';
import { isProjectLate } from './portfolio.helpers';
import { ProjectHealthBadge } from './ProjectHealthSection';
import ProjectTeamNames from './ProjectTeamNames';
import { useT } from '@/i18n/useT';

const valueBtn =
  'inline-flex items-center gap-1.5 min-h-11 md:min-h-8 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))] enabled:hover:underline disabled:cursor-default';

export const ProjectRowName = ({ project, teams, onOpenProject }: {
  project: TeamProject;
  teams: OrgTeam[];
  onOpenProject: (projectId: string) => void;
}) => {
  const { t: pf } = useT('portfolio');
  return (
    <th scope="row" className="px-2 py-2.5 text-left font-normal max-w-[260px]">
      <button
        type="button"
        onClick={() => onOpenProject(project.id)}
        data-guide-item
        aria-label={pf('openProject', { name: project.name })}
        className="flex items-start gap-2 min-h-11 md:min-h-0 min-w-0 text-left rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
      >
        <span className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${projectColor(project.color).dot}`} aria-hidden="true" />
        <span className="min-w-0 block font-semibold text-[rgb(var(--color-text-primary))] break-words hover:underline">{project.name}</span>
      </button>
      <ProjectTeamNames teams={teams} className="pl-[18px]" />
    </th>
  );
};

export const ProjectRowHealth = ({ project, canEdit, open, onToggle }: {
  project: TeamProject;
  canEdit: boolean;
  open: boolean;
  onToggle: () => void;
}) => {
  const { t: pf } = useT('portfolio');
  return (
    <button
      type="button"
      className={`${valueBtn} whitespace-nowrap text-caption`}
      disabled={!canEdit}
      aria-expanded={canEdit ? open : undefined}
      aria-label={canEdit ? pf('attention.healthAria', {
        name: project.name,
        health: project.health ? pf(`health.${project.health}`) : pf('attention.undeclared'),
      }) : undefined}
      onClick={onToggle}
    >
      {project.health
        ? <ProjectHealthBadge health={project.health} />
        : <span className="italic text-[rgb(var(--color-text-muted))]">{pf('attention.undeclared')}</span>}
      {canEdit && <ChevronDown size={12} className={`shrink-0 text-[rgb(var(--color-text-muted))] ${open ? 'rotate-180' : ''}`} aria-hidden="true" />}
    </button>
  );
};

export const ProjectRowEnd = ({ project, canEdit, open, onToggle }: {
  project: TeamProject;
  canEdit: boolean;
  open: boolean;
  onToggle: () => void;
}) => {
  const { t: pf } = useT('portfolio');
  const late = isProjectLate(project);
  const value = project.dueDate ? (
    <span className={late ? 'font-semibold text-red-600 dark:text-red-400' : undefined}>
      {format(parseISO(project.dueDate), 'd MMM', { locale: getDateLocale() })}{late && ` · ${pf('attention.passed')}`}
    </span>
  ) : <span className="italic text-[rgb(var(--color-text-muted))]">{pf('attention.toSet')}</span>;
  return (
    <td className="px-2 py-2.5 hidden md:table-cell text-xs text-[rgb(var(--color-text-secondary))] whitespace-nowrap">
      {canEdit && !project.archivedAt ? (
        <button type="button" className={valueBtn} aria-haspopup="dialog" aria-expanded={open} onClick={onToggle}>
          <span className="sr-only">{pf('attention.pick.due', { name: project.name })} </span>
          {value}
        </button>
      ) : value}
    </td>
  );
};

export const ProjectRowOwner = ({ project, owner, canSet, open, onToggle }: {
  project: TeamProject;
  owner?: OrgMember;
  canSet: boolean;
  open: boolean;
  onToggle: () => void;
}) => {
  const { t: pf } = useT('portfolio');
  const unset = <span className="italic text-[rgb(var(--color-text-muted))]">{pf('attention.toSet')}</span>;
  return (
    <td className="px-2 py-2.5 hidden xl:table-cell">
      {owner ? (
        <span className="inline-flex items-center gap-1.5 min-w-0 text-[rgb(var(--color-text-secondary))]">
          <MemberAvatar avatar={owner.avatar} name={owner.displayName} size={20} />
          <span className="break-words">{owner.displayName}</span>
        </span>
      ) : canSet ? (
        <button type="button" className={`${valueBtn} text-xs`} aria-expanded={open} aria-label={pf('attention.setAria.owner', { name: project.name })} onClick={onToggle}>
          {unset}
        </button>
      ) : <span className="text-xs">{unset}</span>}
    </td>
  );
};
