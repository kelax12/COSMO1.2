// Responsable ou date d'un projet, réglés sur place : les choix se déplient
// sous la valeur, sans menu qui recouvre la liste.

import { Suspense, type ComponentProps } from 'react';
import type { DateCalendarPanel as PanelType } from '@/components/ui/date-picker';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { isMemberActive, type OrgMember } from '@/modules/organizations';
import { useUpdateTeamProject, type TeamProject } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import MemberAvatar from './MemberAvatar';

// Le calendrier ne pèse que pour qui fixe une date (budget du chunk de l'onglet).
const DateCalendarPanel = lazyWithRetry<ComponentProps<typeof PanelType>>(() =>
  import('@/components/ui/date-picker').then((m) => ({ default: m.DateCalendarPanel })));

export type ProjectField = 'owner' | 'start' | 'due';

interface ProjectFieldChoicesProps {
  project: TeamProject;
  field: ProjectField;
  members: OrgMember[];
  onClose: () => void;
}

const ProjectFieldChoices = ({ project, field, members, onClose }: ProjectFieldChoicesProps) => {
  const { t: pf } = useT('portfolio');
  const update = useUpdateTeamProject(project.orgId);
  const save = (input: { ownerId?: string; startDate?: string; dueDate?: string }) => {
    update.mutate({ projectId: project.id, input });
    onClose();
  };
  const label = pf(`attention.pick.${field}`, { name: project.name });

  return (
    <div role="group" aria-label={label} className="space-y-2 whitespace-normal text-left">
      {field === 'owner' ? (
        <div className="flex flex-wrap gap-1.5">
          {members.filter((m) => isMemberActive(m)).map((m) => (
            <button
              key={m.userId}
              type="button"
              onClick={() => save({ ownerId: m.userId })}
              className="inline-flex items-center gap-1.5 h-11 md:h-9 px-2.5 rounded-lg border border-[rgb(var(--color-border))] text-sm text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
            >
              <MemberAvatar avatar={m.avatar} name={m.displayName} size={20} /> {m.displayName}
            </button>
          ))}
        </div>
      ) : (
        <div className="w-fit max-w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]">
          {/* CHECK serveur : début <= fin. */}
          <Suspense fallback={<div className="h-64 w-64" aria-hidden="true" />}>
            <DateCalendarPanel
              allowClear={false}
              minDate={field === 'due' ? project.startDate ?? undefined : undefined}
              onSelect={(date) => {
                if (!date) return;
                if (field === 'start' && project.dueDate && date > project.dueDate) return;
                save(field === 'start' ? { startDate: date } : { dueDate: date });
              }}
            />
          </Suspense>
        </div>
      )}
      {field === 'start' && project.dueDate && (
        <p className="text-xs text-[rgb(var(--color-text-muted))]">{pf('attention.startBeforeEnd')}</p>
      )}
      <button type="button" onClick={onClose} className="h-11 md:h-8 px-3 rounded-lg text-xs font-semibold text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]">
        {pf('health.cancel')}
      </button>
    </div>
  );
};

export default ProjectFieldChoices;
