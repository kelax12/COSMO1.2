// Responsable ou date d'un projet, réglés sur place : les personnes se déplient
// sous la valeur, une date s'ouvre dans la grande pop-up du calendrier.

import { Suspense, type ComponentProps } from 'react';
import type { DatePopup as PopupType } from '@/components/ui/date-picker';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { isMemberActive, type OrgMember } from '@/modules/organizations';
import { useUpdateTeamProject, type TeamProject } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import MemberAvatar from './MemberAvatar';

// Le calendrier ne pèse que pour qui fixe une date (budget du chunk de l'onglet).
const DatePopup = lazyWithRetry<ComponentProps<typeof PopupType>>(() =>
  import('@/components/ui/date-picker').then((m) => ({ default: m.DatePopup })));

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

  if (field !== 'owner') {
    // CHECK serveur : début <= fin.
    return (
      <Suspense fallback={null}>
        <DatePopup
          title={label}
          value={(field === 'start' ? project.startDate : project.dueDate) ?? undefined}
          allowClear={false}
          minDate={field === 'due' ? project.startDate ?? undefined : undefined}
          note={field === 'start' && project.dueDate ? pf('attention.startBeforeEnd') : undefined}
          onClose={onClose}
          onSelect={(date) => {
            if (!date || (field === 'start' && project.dueDate && date > project.dueDate)) return;
            save(field === 'start' ? { startDate: date } : { dueDate: date });
          }}
        />
      </Suspense>
    );
  }

  return (
    <div role="group" aria-label={label} className="space-y-2 whitespace-normal text-left">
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
      <button type="button" onClick={onClose} className="h-11 md:h-8 px-3 rounded-lg text-xs font-semibold text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]">
        {pf('health.cancel')}
      </button>
    </div>
  );
};

export default ProjectFieldChoices;
