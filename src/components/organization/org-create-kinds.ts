import type { EffectiveOrgPermissions } from '@/modules/organizations';

export type OrgCreateKind = 'task' | 'project' | 'okr' | 'event' | 'invite';

/**
 * Ce que le menu « Créer » propose, dans l'ordre, selon les droits réels (les
 * mêmes que les boutons de chaque écran ; le serveur tranche). Un événement
 * est ouvert à tous : on y invite au moins soi-même (mig. 128).
 */
export const creatableKinds = (
  can: Pick<EffectiveOrgPermissions, 'task.create' | 'project.create' | 'okr.create' | 'member.invite'>,
  isAdmin: boolean,
): OrgCreateKind[] => {
  const allowed: Record<OrgCreateKind, boolean> = {
    task: can['task.create'],
    project: can['project.create'],
    okr: can['okr.create'],
    event: true,
    invite: isAdmin || can['member.invite'],
  };
  return (Object.keys(allowed) as OrgCreateKind[]).filter((kind) => allowed[kind]);
};
