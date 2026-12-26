// Ce qu'une carte projet dit d'un coup d'œil, et les gestes faits sur place.

import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject } from '@/modules/team-projects';
import { isProjectLate } from './portfolio.helpers';
import { ProjectHealthBadge } from './ProjectHealthSection';
import ProjectFieldChoices, { type ProjectField } from './ProjectFieldChoices';
import type { ProjectFacts } from './project-attention.helpers';
import { useT } from '@/i18n/useT';

/** Santé, retards, fin, prochaine échéance et responsable. */
export const ProjectCardFacts = ({ project, facts, ownerName }: {
  project: TeamProject;
  facts: ProjectFacts;
  ownerName?: string;
}) => {
  const { t: pf, tp: tpf } = useT('portfolio');
  const late = isProjectLate(project);
  const shortDate = (d: string) => format(parseISO(d), 'd MMM', { locale: getDateLocale() });
  return (
    <span className="basis-full pl-6 max-md:basis-0 max-md:grow max-md:min-w-48 max-md:pl-0 max-md:text-label flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-[rgb(var(--color-text-secondary))]">
      {project.health
        ? <ProjectHealthBadge health={project.health} />
        : <span className="italic text-[rgb(var(--color-text-muted))]">{pf('attention.undeclared')}</span>}
      <span className={facts.overdue > 0 ? 'font-semibold text-[rgb(var(--color-danger-text))]' : undefined}>
        {tpf('attention.overdue', facts.overdue)}
      </span>
      {/* Téléphone : santé et retards, puis prochaine échéance et fin. */}
      <span className="basis-full md:hidden" aria-hidden="true" />
      <span className={`max-md:order-last ${late ? 'font-semibold text-red-600 dark:text-red-400' : ''}`}>
        {project.dueDate
          ? `${pf('dueOn', { date: shortDate(project.dueDate) })}${late ? ` · ${pf('attention.passed')}` : ''}`
          : pf('attention.endUnset')}
      </span>
      {facts.next && (
        <span>{pf('attention.nextLine', { name: facts.next.name ?? pf('attention.aTask'), date: shortDate(facts.next.date) })}</span>
      )}
      <span className="max-md:hidden">{pf('col.owner')} : {ownerName ?? pf('attention.toSet')}</span>
    </span>
  );
};

/** « Fixer » ce qui manque. */
export const ProjectCardActions = ({ project, members, canEdit, canChangeOwner }: {
  project: TeamProject;
  members: OrgMember[];
  canEdit: boolean;
  canChangeOwner: boolean;
}) => {
  const { t: pf } = useT('portfolio');
  const [unfolded, setUnfolded] = useState<ProjectField | null>(null);
  const setters: ProjectField[] = [
    ...(!project.dueDate && canEdit ? ['due' as const] : []),
    ...(!project.ownerId && canChangeOwner ? ['owner' as const] : []),
  ];
  const toggle = (next: ProjectField) => setUnfolded((v) => (v === next ? null : next));
  if (setters.length === 0 && !unfolded) return null;

  return (
    <div className="px-4 pb-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        {setters.map((field) => (
          <button key={field} type="button" aria-expanded={unfolded === field} onClick={() => toggle(field)} className="min-h-11 md:min-h-8 px-3 rounded-lg text-xs font-medium border border-dashed border-[rgb(var(--color-border))] max-md:border-0 max-md:rounded-full max-md:bg-[rgb(var(--color-chip-bg))] max-md:min-h-9 text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]">
            {pf(`attention.setAction.${field}`)}
          </button>
        ))}
      </div>
      {unfolded && (
        <ProjectFieldChoices project={project} field={unfolded} members={members} onClose={() => setUnfolded(null)} />
      )}
    </div>
  );
};
