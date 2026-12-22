import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { MyOrganization, OrgMember } from '@/modules/organizations';
import { useOrgSettings } from '@/modules/org-config';
import { useCreateTeamTask, useTeamProjects } from '@/modules/team-projects';
import { buildOrgLink, readEntityParam } from './deep-link.helpers';
import type { OrgCreateKind } from './org-create-kinds';
import { OrgCreateBoundary } from './org-create.context';
import InviteByEmailDialog from './InviteByEmailDialog';
import InviteModeDialog from './InviteModeDialog';
import OrgCreateForms from './OrgCreateForms';
import TeamEventDialog from './TeamEventDialog';
import TeamOKRModal from './TeamOKRModal';
import TeamTaskModal from './TeamTaskModal';

export interface OrgCreateContextProps {
  org: MyOrganization;
  members: OrgMember[];
  currentUserId?: string;
  isAdmin: boolean;
  canInvite: boolean;
  seatsFull: boolean;
}

interface WindowProps extends OrgCreateContextProps {
  onClose: () => void;
}

/** La fiche de tâche en création. Le projet ouvert est proposé, sinon elle le demande. */
const CreateTask = ({ org, members, onClose }: WindowProps) => {
  const [searchParams] = useSearchParams();
  const { data: projects = [], isLoading } = useTeamProjects(org.id);
  const { data: settings } = useOrgSettings(org.id);
  const create = useCreateTeamTask(org.id);
  if (isLoading) return null;
  const active = projects.filter((p) => !p.archivedAt);
  const opened = readEntityParam(searchParams, 'project');
  const defaultProjectId = active.some((p) => p.id === opened) ? opened! : undefined;
  return (
    <OrgCreateBoundary orgId={org.id}>
      <TeamTaskModal
        isCreating
        projects={active}
        members={members}
        defaultProjectId={defaultProjectId}
        requireProjectChoice={!defaultProjectId}
        onCreate={(input) => create.mutateAsync({ ...input, priority: input.priority ?? settings?.defaultTaskPriority })}
        onClose={onClose}
      />
    </OrgCreateBoundary>
  );
};

/** Les canaux d'invitation, puis l'assistant e-mail, comme sur Personnes. */
const Invite = ({ org, members, currentUserId, isAdmin, canInvite, seatsFull, onClose }: WindowProps) => {
  const [emails, setEmails] = useState<string | null>(null);
  if (emails !== null) {
    return (
      <InviteByEmailDialog
        orgId={org.id}
        members={members}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
        initialEmails={emails}
        onClose={onClose}
      />
    );
  }
  return (
    <InviteModeDialog
      org={org}
      currentUserId={currentUserId}
      isAdmin={isAdmin}
      canInvite={canInvite}
      seatsFull={seatsFull}
      onChooseEmail={setEmails}
      onClose={onClose}
    />
  );
};

/** Les fenêtres de création existantes, rouvertes depuis l'en-tête. Aucune n'est réécrite ici. */
const OrgCreateWindows = ({ kind, ...props }: WindowProps & { kind: OrgCreateKind }) => {
  const navigate = useNavigate();
  const { org, members, currentUserId, isAdmin, onClose } = props;
  switch (kind) {
    case 'task':
      return <CreateTask {...props} />;
    case 'project':
      return (
        <OrgCreateForms
          orgId={org.id}
          request={{ kind: 'project', options: { onCreated: (id) => navigate(buildOrgLink('projects', { project: id })) } }}
          onClose={onClose}
        />
      );
    case 'okr':
      return <TeamOKRModal orgId={org.id} onClose={onClose} />;
    case 'event':
      return <TeamEventDialog open onClose={onClose} members={members} currentUserId={currentUserId} isAdmin={isAdmin} />;
    case 'invite':
      return <Invite {...props} />;
  }
};

export default OrgCreateWindows;
