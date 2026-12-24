import { useState } from 'react';
import { ShieldCheck, UserRound } from 'lucide-react';
import {
  ORG_PERMISSION_KEYS,
  effectivePermissions,
  isAssignmentActive,
  useOrgMemberDefaults,
  type OrgMember,
  type OrgRoleAssignment,
} from '@/modules/organizations';
import { useSaveOrgSettings } from '@/modules/org-config';
import { useT } from '@/i18n/useT';
import { toast } from '@/lib/toast';
import RoleEditorSheet from './RoleEditorSheet';
import { LoadFailed } from './OrgPagePrimitives';

interface BaseRoleRowsProps {
  orgId: string;
  members: OrgMember[];
  assignments: OrgRoleAssignment[];
  /** Les droits du rôle Membre sont un réglage d'organisation : admin seul (mig. 232). */
  isAdmin: boolean;
}

/**
 * Les deux rôles qui existent toujours, en tête de la liste des rôles :
 * Administrateur (tout, non modifiable) et Membre (modifiable).
 */
const BaseRoleRows = ({ orgId, members, assignments, isAdmin }: BaseRoleRowsProps) => {
  const { t } = useT('org');
  const { t: ta, tp } = useT('orgAdmin');
  const { memberDefaults, isLoading, isLoadingError, refetch } = useOrgMemberDefaults(orgId);
  const save = useSaveOrgSettings(orgId);
  const [editing, setEditing] = useState(false);

  const now = new Date();
  const holding = new Set(assignments.filter((a) => isAssignmentActive(a, now)).map((a) => a.userId));
  const admins = members.filter((m) => m.role === 'admin').length;
  const plain = members.filter((m) => m.role !== 'admin' && !holding.has(m.userId)).length;
  const rights = effectivePermissions({
    member: { orgId, userId: '', role: 'member', joinedAt: '', displayName: '' },
    memberDefaults,
  });
  const granted = ORG_PERMISSION_KEYS.filter((key) => rights[key]);

  const row = 'flex items-center gap-3 px-3 py-3';
  const badge = 'shrink-0 text-xs px-2 py-0.5 rounded-md bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-secondary))]';
  const name = 'block text-sm font-semibold text-[rgb(var(--color-text-primary))] truncate';
  const hint = 'block text-xs text-[rgb(var(--color-text-muted))] truncate';

  return (
    <>
      <li className={row}>
        <ShieldCheck size={14} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
        <span className="flex-1 min-w-0">
          <span className={name}>{t('roles.admin')}</span>
          <span className={hint}>{ta('settings.permissionsAdminAll')}</span>
        </span>
        <span className={badge}>{tp('customRoles.holders', admins)}</span>
        <span className="w-8 shrink-0" aria-hidden="true" />
      </li>
      <li className={row}>
        <UserRound size={14} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
        <button type="button" disabled={!isAdmin || isLoading || isLoadingError} onClick={() => setEditing(true)} className="flex-1 min-w-0 text-left">
          <span className={name}>{t('roles.member')}</span>
          {!isLoadingError && <span className={hint}>{tp('customRoles.permissionCount', granted.length)}</span>}
        </button>
        <LoadFailed when={isLoadingError} message={ta('loadErrors.permissions')} onRetry={() => void refetch()} />
        <span className={badge}>{tp('customRoles.holders', plain)}</span>
        <span className="w-8 shrink-0" aria-hidden="true" />
      </li>

      {editing && (
        <RoleEditorSheet
          memberRole
          initial={{ name: t('roles.member'), color: '#6366f1', grantedKeys: granted, assignTargets: ['everyone'] }}
          editing
          pending={save.isPending}
          onSave={(input) => save.mutate(
            { memberDefaultPerms: input.grantedKeys },
            { onSuccess: () => { setEditing(false); toast.success(ta('customRoles.memberSaved')); } },
          )}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  );
};

export default BaseRoleRows;
