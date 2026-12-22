// Ce qu'une carte projet dit d'un coup d'œil, et les gestes faits sur place.

import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject } from '@/modules/team-projects';
import { isProjectLate } from './portfolio.helpers';
import { ProjectHealthBadge } from './ProjectHealthSection';
import ProjectCheckin from './ProjectCheckin';
import ProjectFieldChoices, { type ProjectField } from './ProjectFieldChoices';
import { daysSinceCheckin, expectsCheckin, isCheckinDue, type ProjectFacts } from './project-attention.helpers';
import { useT } from '@/i18n/useT';

/** Santé, retards, fin, prochaine échéance, responsable et dernier point. */
export const ProjectCardFacts = ({ project, facts, ownerName }: {
  project: TeamProject;
  facts: ProjectFacts;
  ownerName?: string;
}) => {
  const { t: pf, tp: tpf } = useT('portfolio');
  const late = isProjectLate(project);
  const days = daysSinceCheckin(project);
  const shortDate = (d: string) => format(parseISO(d), 'd MMM', { locale: getDateLocale() });
  return (
    <span className="basis-full pl-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-[rgb(var(--color-text-secondary))]">
      {project.health
        ? <ProjectHealthBadge health={project.health} />
        : <span className="italic text-[rgb(var(--color-text-muted))]">{pf('attention.undeclared')}</span>}
      <span className={facts.overdue > 0 ? 'font-bold text-red-600 dark:text-red-400' : undefined}>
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
      {expectsCheckin(project) && (
        <span className="max-md:hidden text-[rgb(var(--color-text-muted))]">
          {days === null ? pf('attention.neverChecked') : days === 0 ? pf('attention.checkedToday') : tpf('attention.checkedAgo', days)}
        </span>
      )}
    </span>
  );
};

/** Invitation du responsable, et « fixer » ce qui manque. */
export const ProjectCardActions = ({ project, facts, members, canEdit, canChangeOwner, currentUserId }: {
  project: TeamProject;
  facts: ProjectFacts;
  members: OrgMember[];
  canEdit: boolean;
  canChangeOwner: boolean;
  currentUserId?: string;
}) => {
  const { t: pf } = useT('portfolio');
  const [unfolded, setUnfolded] = useState<'checkin' | ProjectField | null>(null);
  const invited = !!currentUserId && project.ownerId === currentUserId && isCheckinDue(project);
  const setters: ProjectField[] = [
    ...(!project.dueDate && canEdit ? ['due' as const] : []),
    ...(!project.ownerId && canChangeOwner ? ['owner' as const] : []),
  ];
  const toggle = (next: 'checkin' | ProjectField) => setUnfolded((v) => (v === next ? null : next));
  if (!invited && setters.length === 0 && !unfolded) return null;

  return (
    <div className="px-4 pb-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        {invited && (
          <button type="button" aria-expanded={unfolded === 'checkin'} onClick={() => toggle('checkin')} className="min-h-11 md:min-h-8 px-3 rounded-lg text-xs font-semibold border border-[rgb(var(--color-accent))] text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))]">
            {pf('attention.checkinAction')}
          </button>
        )}
        {setters.map((field) => (
          <button key={field} type="button" aria-expanded={unfolded === field} onClick={() => toggle(field)} className="min-h-11 md:min-h-8 px-3 rounded-lg text-xs font-medium border border-dashed border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]">
            {pf(`attention.setAction.${field}`)}
          </button>
        ))}
      </div>
      {unfolded === 'checkin' && <ProjectCheckin project={project} facts={facts} onClose={() => setUnfolded(null)} />}
      {unfolded && unfolded !== 'checkin' && (
        <ProjectFieldChoices project={project} field={unfolded} members={members} onClose={() => setUnfolded(null)} />
      )}
    </div>
  );
};
