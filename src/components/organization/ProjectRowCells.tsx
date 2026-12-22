// Cellules d'une ligne du portefeuille.

import { format, parseISO } from 'date-fns';
import { ChevronDown, Link2 } from 'lucide-react';
import { getDateLocale } from '@/i18n/format';
import type { OrgTeam } from '@/modules/org-teams';
import type { TeamProject } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import MemberAvatar from './MemberAvatar';
import { projectColor } from './team-projects.helpers';
import { PROJECT_STATUS_META, isProjectLate } from './portfolio.helpers';
import { ProjectHealthBadge } from './ProjectHealthSection';
import { daysSinceCheckin, expectsCheckin } from './project-attention.helpers';
import TeamColorDot from './TeamColorDot';
import { useT } from '@/i18n/useT';

const valueBtn =
  'inline-flex items-center gap-1.5 min-h-11 md:min-h-8 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))] enabled:hover:underline disabled:cursor-default';

export const ProjectRowName = ({ project, team, blockers, invited, onOpenProject }: {
  project: TeamProject;
  /** Le point de la semaine de la personne connectée manque : dit sans ajouter de ligne. */
  invited: boolean;
  team?: OrgTeam;
  blockers: TeamProject[];
  onOpenProject: (projectId: string) => void;
}) => {
  const { t: pf, tp: tpf } = useT('portfolio');
  const status = project.status ?? 'active';
  const days = daysSinceCheckin(project);
  const blockedBy = pf('blockedBy', { names: blockers.map((b) => b.name).join(', ') });
  const shortDate = (d: string) => format(parseISO(d), 'd MMM', { locale: getDateLocale() });
  return (
    <th scope="row" className="px-3 py-2.5 text-left font-normal max-w-[280px]">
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
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-[18px] text-caption text-[rgb(var(--color-text-muted))] md:flex-nowrap md:whitespace-nowrap">
        {status !== 'active' && (
          <span className={`font-semibold px-1.5 rounded-full ${PROJECT_STATUS_META[status].soft}`}>{pf(`status.${status}`)}</span>
        )}
        {team && <span className="inline-flex items-center gap-1"><TeamColorDot color={team.color} size={6} />{team.name}</span>}
        {expectsCheckin(project) && (
          <span className={invited ? 'font-semibold text-[rgb(var(--color-accent))]' : undefined}>{invited ? pf('lotSante.checkinDue') : days === null ? pf('attention.neverChecked') : days === 0 ? pf('attention.checkedToday') : tpf('attention.checkedAgo', days)}</span>
        )}
        {/* Sur téléphone, les colonnes masquées se lisent ici. */}
        <span className="md:hidden">
          {project.dueDate ? pf('dueOn', { date: shortDate(project.dueDate) }) : pf('attention.endUnset')}
        </span>
        {blockers.length > 0 && (
          <span className="inline-flex min-w-0 items-center gap-0.5 text-amber-700 dark:text-amber-400" title={blockedBy}>
            <Link2 size={10} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 md:truncate">{blockedBy}</span>
          </span>
        )}
      </span>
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
    <td className="px-3 py-2.5 hidden md:table-cell text-xs text-[rgb(var(--color-text-secondary))] whitespace-nowrap">
      {!project.dueDate && canEdit ? (
        <button type="button" className={valueBtn} aria-expanded={open} aria-label={pf('attention.setAria.due', { name: project.name })} onClick={onToggle}>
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
    <td className="px-3 py-2.5 hidden lg:table-cell">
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
