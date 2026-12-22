// Données et droits du bloc « Liens ». L'affichage est dans `TeamLinksView`.
import { useMemo } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useOrgMembers } from '@/modules/organizations';
import { useTeamProjectMembers, useTeamProjects } from '@/modules/team-projects';
import {
  linkRights, useAddTeamLink, useLinkRemovals, useTeamLinks, type LinkParent, type TeamLink,
} from '@/modules/team-attachments';
import { toast } from '@/lib/toast';
import { useT } from '@/i18n/useT';
import TeamLinksView from './TeamLinksView';

export interface TeamLinksProps {
  orgId: string;
  projectId: string;
  /** Liens de cette tâche plutôt que du projet. */
  taskId?: string;
}

const NONE: TeamLink[] = [];

const TeamLinksSection = ({ orgId, projectId, taskId }: TeamLinksProps) => {
  const { t } = useT('teamLinks');
  const { user } = useAuth();
  const parent = useMemo<LinkParent>(
    () => (taskId ? { kind: 'task', id: taskId } : { kind: 'project', id: projectId }), [taskId, projectId],
  );
  const { data, isError, refetch } = useTeamLinks(parent);
  const { data: projects } = useTeamProjects(orgId);
  const { data: projectMembers = [] } = useTeamProjectMembers(orgId);
  const { data: members = [] } = useOrgMembers(orgId);
  const add = useAddTeamLink(orgId, parent);
  const removals = useLinkRemovals(parent, user?.id, () => toast.error(t('removeFailed')));

  // `null` : la mig. 285 n'est pas en base. `undefined` : pas encore lu.
  if (data === null || (data === undefined && !isError)) return null;

  const rights = linkRights({
    userId: user?.id,
    isAdmin: members.some((m) => m.userId === user?.id && m.role === 'admin'),
    project: projects?.find((p) => p.id === projectId),
    projectMembers,
  });
  const authorOf = (link: TeamLink) =>
    (link.authorId && link.authorId === user?.id ? t('you') : members.find((m) => m.userId === link.authorId)?.displayName);

  return (
    <TeamLinksView
      variant={taskId ? 'compact' : 'card'}
      links={data ?? NONE}
      loadFailed={data === undefined}
      onRetry={() => void refetch()}
      rights={rights}
      removals={removals.states}
      authorOf={authorOf}
      adding={add.isPending}
      onAdd={(input) => add.mutateAsync(input).then(() => undefined)}
      onRemove={removals.remove}
      onUndo={removals.undo}
    />
  );
};

export default TeamLinksSection;
