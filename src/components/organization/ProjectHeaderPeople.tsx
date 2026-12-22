// Qui voit ce projet, et le geste pour y ajouter quelqu'un.

import { useState } from 'react';
import { Plus, UsersRound, UserPlus } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { OrgMember } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import MemberAvatar from './MemberAvatar';

const AVATARS_SHOWN = 5;

interface ProjectHeaderPeopleProps {
  viewers: OrgMember[];
  canAdd: boolean;
  onManageRoles: () => void;
  onAddPeople: (mode: 'person' | 'team') => void;
}

const ProjectHeaderPeople = ({ viewers, canAdd, onManageRoles, onAddPeople }: ProjectHeaderPeopleProps) => {
  const { t: pf } = useT('portfolio');
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  return (
    <div className="flex items-center" aria-label={pf('members.viewersAria', { count: viewers.length })} role="group" data-guide-id="project-detail-viewers">
      <button
        type="button"
        onClick={onManageRoles}
        aria-label={pf('members.rolesOpen')}
        title={pf('members.rolesOpen')}
        className="flex -space-x-1.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
      >
        {viewers.slice(0, AVATARS_SHOWN).map((m) => (
          <span key={m.userId} title={m.displayName} className="rounded-full ring-2 ring-[rgb(var(--color-surface))]">
            <MemberAvatar avatar={m.avatar} name={m.displayName} size={26} />
          </span>
        ))}
        {viewers.length > AVATARS_SHOWN && (
          <span className="w-[26px] h-[26px] rounded-full ring-2 ring-[rgb(var(--color-surface))] bg-[rgb(var(--color-hover))] text-[11px] font-semibold tabular-nums text-[rgb(var(--color-text-secondary))] flex items-center justify-center">
            +{viewers.length - AVATARS_SHOWN}
          </span>
        )}
      </button>
      {canAdd && (
        <Popover open={addMenuOpen} onOpenChange={setAddMenuOpen}>
        <PopoverTrigger
          data-guide-id="project-detail-audience"
          aria-label={pf('members.open')}
          title={pf('members.open')}
          className="ml-1.5 w-[26px] h-[26px] rounded-full border border-dashed border-[rgb(var(--color-border))] text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-accent))] hover:border-[rgb(var(--color-accent))] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
        >
          <Plus size={14} aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-56 p-1">
          {(['person', 'team'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              data-guide-id={mode === 'person' ? 'project-audience-add-person' : 'project-audience-add-team'}
              onClick={() => { setAddMenuOpen(false); onAddPeople(mode); }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]"
            >
              {mode === 'person' ? <UserPlus size={15} aria-hidden="true" /> : <UsersRound size={15} aria-hidden="true" />}
              {pf(mode === 'person' ? 'members.addMember' : 'members.addTeam')}
            </button>
          ))}
        </PopoverContent>
        </Popover>
      )}
    </div>
  );
};

export default ProjectHeaderPeople;
