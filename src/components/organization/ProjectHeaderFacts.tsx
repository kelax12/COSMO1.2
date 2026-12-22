// Responsable, dates et avancement. Ce qui manque s'affiche « À fixer ».

import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import { projectColor } from './team-projects.helpers';
import type { ProjectProgress } from './portfolio.helpers';
import ProjectFieldChoices, { type ProjectField } from './ProjectFieldChoices';
import MemberAvatar from './MemberAvatar';

interface ProjectHeaderFactsProps {
  project: TeamProject;
  members: OrgMember[];
  progress: ProjectProgress;
  canEdit: boolean;
  /** `project.edit` : seul ce droit change le responsable. */
  canManageAudience: boolean;
}

const ProjectHeaderFacts = ({ project, members, progress, canEdit, canManageAudience }: ProjectHeaderFactsProps) => {
  const { t } = useT('org');
  const { t: pf } = useT('portfolio');
  const [field, setField] = useState<ProjectField | null>(null);
  const color = projectColor(project.color);
  const owner = project.ownerId ? members.find((m) => m.userId === project.ownerId) : undefined;
  const longDate = (d: string) => format(parseISO(d), 'd MMMM yyyy', { locale: getDateLocale() });

  /** Une date fixée se change au clic, comme dans la liste. */
  const dateValue = (which: 'start' | 'due', day: string | null | undefined) => {
    if (!day) return unset(which, canEdit);
    if (!canEdit || project.archivedAt) return longDate(day);
    return (
      <button
        type="button"
        onClick={() => setField(which)}
        aria-haspopup="dialog"
        aria-label={`${longDate(day)}, ${pf(`attention.pick.${which}`, { name: project.name })}`}
        className="-mx-1.5 min-h-11 rounded-lg px-1.5 text-left hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))] md:min-h-7"
      >
        {longDate(day)}
      </button>
    );
  };

  /** Valeur d'un champ manquant : « À fixer », réglable sur place selon le droit. */
  const unset = (which: ProjectField, allowed: boolean) =>
    allowed && !project.archivedAt ? (
      <button
        type="button"
        onClick={() => setField((f) => (f === which ? null : which))}
        aria-expanded={field === which}
        aria-label={pf(`attention.setAria.${which}`, { name: project.name })}
        className="min-h-11 md:min-h-7 px-2.5 rounded-lg border border-dashed border-[rgb(var(--color-border))] font-medium text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
      >
        {pf('attention.toSet')}
      </button>
    ) : <span className="italic text-[rgb(var(--color-text-muted))]">{pf('attention.toSet')}</span>;

  return (
    <>
      <dl className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
        <div>
          <dt className="text-caption font-semibold uppercase tracking-wide text-[rgb(var(--color-text-muted))]">{pf('col.owner')}</dt>
          <dd className="mt-1 flex items-center gap-1.5 text-[rgb(var(--color-text-primary))]">
            {owner ? (
              <><MemberAvatar avatar={owner.avatar} name={owner.displayName} size={20} /> {owner.displayName}</>
            ) : unset('owner', canManageAudience)}
          </dd>
        </div>
        <div>
          <dt className="text-caption font-semibold uppercase tracking-wide text-[rgb(var(--color-text-muted))]">{pf('attention.colStart')}</dt>
          <dd className="mt-1 text-[rgb(var(--color-text-primary))]">
            {dateValue('start', project.startDate)}
          </dd>
        </div>
        <div>
          <dt className="text-caption font-semibold uppercase tracking-wide text-[rgb(var(--color-text-muted))]">{pf('attention.colEnd')}</dt>
          <dd className="mt-1 text-[rgb(var(--color-text-primary))]">
            {dateValue('due', project.dueDate)}
          </dd>
        </div>
        <div>
          <dt className="text-caption font-semibold uppercase tracking-wide text-[rgb(var(--color-text-muted))]">{pf('col.progress')}</dt>
          <dd className="mt-1 flex items-center gap-2">
            <span className="flex-1 min-w-0 max-w-[180px] h-2 rounded-full bg-[rgb(var(--color-hover))] overflow-hidden" aria-hidden="true">
              <span className={`block h-full rounded-full ${color.dot}`} style={{ width: `${progress.percent}%` }} />
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums text-[rgb(var(--color-text-primary))]">
              {t('project.doneOf', { done: progress.done, total: progress.total })}
            </span>
          </dd>
        </div>
      </dl>
      {field && (
        <div className="mt-3">
          <ProjectFieldChoices project={project} field={field} members={members} onClose={() => setField(null)} />
        </div>
      )}
    </>
  );
};

export default ProjectHeaderFacts;
