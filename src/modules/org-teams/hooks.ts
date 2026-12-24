// ═══════════════════════════════════════════════════════════════════
// ORG-TEAMS MODULE - React Query hooks
// ═══════════════════════════════════════════════════════════════════

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/lib/toast';
import { getOrgTeamsRepository } from '@/lib/repository.factory';
import { orgTeamKeys } from './constants';
import type { CreateOrgTeamInput, DeleteTeamInput, UpdateOrgTeamInput } from './types';
import { teamProjectKeys } from '@/modules/team-projects/constants';
import { teamOkrKeys } from '@/modules/team-okrs/constants';
import { translator } from '@/i18n/useT';

const useRepo = () => getOrgTeamsRepository();

export { useOrgTeams, useOrgTeamMembers } from './queries';

export const useCreateOrgTeam = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: (input: CreateOrgTeamInput) => repository.createTeam(orgId, input),
    onSuccess: () => {
      toast.success(translator('errors').t('success.teamCreated'));
      queryClient.invalidateQueries({ queryKey: orgTeamKeys.teams(orgId) });
    },
    onError: (error: Error) => toast.error(translator('errors').t('mutation.createTeam', { message: error.message })),
  });
};

/** Ce que rend le formulaire « Nouvelle équipe » : l'équipe, ses membres, son responsable. */
export interface CreateTeamFullInput {
  name: string;
  color: string;
  memberIds: string[];
  /** Responsable d'équipe (mig. 107) : gère ses membres et ses projets. */
  leadId: string | null;
}

/**
 * Crée une équipe PUIS y ajoute les membres choisis, puis nomme son
 * responsable : LE résultat de tout formulaire « Nouvelle équipe », d'où
 * qu'on l'ouvre (cohérence globale). Le mini-formulaire du modal
 * d'OKR créait une équipe sans aucun membre ; celui de Membres, de Pyramide
 * et de Projets, avec.
 *
 * Audit des popups : le responsable se nomme à la création. Il
 * est ajouté aux membres s'il n'y figurait pas, un responsable hors de son
 * équipe n'aurait aucun sens pour la RLS (mig. 107).
 *
 * Une fois l'équipe créée, un ajout refusé (déjà dit par son toast) n'arrête
 * rien : rejeter laissait le formulaire ouvert, et réessayer créait une
 * seconde équipe.
 */
export const useCreateTeamWithMembers = (orgId: string) => {
  const createTeam = useCreateOrgTeam(orgId);
  const addTeamMember = useAddTeamMember(orgId);
  const setTeamLead = useSetTeamLead(orgId);
  return async ({ name, color, memberIds, leadId }: CreateTeamFullInput) => {
    const team = await createTeam.mutateAsync({ name, color });
    const ids = leadId && !memberIds.includes(leadId) ? [...memberIds, leadId] : memberIds;
    for (const userId of ids) {
      await addTeamMember.mutateAsync({ teamId: team.id, userId }).catch(() => undefined);
    }
    if (leadId) await setTeamLead.mutateAsync({ teamId: team.id, userId: leadId, isLead: true }).catch(() => undefined);
    return team;
  };
};

/** Ce que rend le même formulaire ouvert en modification. */
export interface EditTeamFullInput extends CreateTeamFullInput {
  description: string | null;
}

/** Les champs de la fiche que la personne a changés, et eux seuls. */
const changedTeamFields = (opened: EditTeamFullInput, next: EditTeamFullInput): UpdateOrgTeamInput => ({
  ...(next.name !== opened.name ? { name: next.name } : {}),
  ...(next.color !== opened.color ? { color: next.color } : {}),
  ...(next.description !== opened.description ? { description: next.description } : {}),
});

/**
 * Modification d'une équipe par le formulaire de création : fiche,
 * puis écart de membres, puis responsable. Les ajouts et la nouvelle couronne
 * passent AVANT les retraits : un responsable qui se retire la couronne en
 * premier perdrait le droit d'appliquer le reste (`can_manage_team`, mig. 107).
 *
 * Le formulaire ne porte qu'une couronne : seul le responsable affiché
 * (`previousLeadId`) est remplacé, les autres responsables restent nommés.
 *
 * L'écart se mesure contre `opened`, l'équipe telle que le formulaire l'a
 * montrée : comparer aux membres du moment retirait ceux qu'une autre personne
 * venait d'ajouter. `currentIds` évite de rejouer un geste déjà fait.
 */
export const useEditTeamWithMembers = (orgId: string) => {
  const updateTeam = useUpdateOrgTeam(orgId);
  const addTeamMember = useAddTeamMember(orgId);
  const removeTeamMember = useRemoveTeamMember(orgId);
  const setTeamLead = useSetTeamLead(orgId);
  return async (
    teamId: string,
    opened: EditTeamFullInput,
    next: EditTeamFullInput,
    currentIds: string[],
  ) => {
    const { memberIds, leadId } = next;
    await updateTeam.mutateAsync({ teamId, input: changedTeamFields(opened, next) });
    const ids = leadId && !memberIds.includes(leadId) ? [...memberIds, leadId] : memberIds;
    for (const userId of ids.filter((id) => !opened.memberIds.includes(id) && !currentIds.includes(id))) {
      await addTeamMember.mutateAsync({ teamId, userId });
    }
    if (leadId && leadId !== opened.leadId) {
      await setTeamLead.mutateAsync({ teamId, userId: leadId, isLead: true });
    }
    for (const userId of opened.memberIds.filter((id) => !ids.includes(id) && currentIds.includes(id))) {
      await removeTeamMember.mutateAsync({ teamId, userId });
    }
    if (opened.leadId && opened.leadId !== leadId && ids.includes(opened.leadId)) {
      await setTeamLead.mutateAsync({ teamId, userId: opened.leadId, isLead: false });
    }
  };
};

/** Fiche d'une équipe : nom, couleur, description (mig. 163). */
export const useUpdateOrgTeam = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: ({ teamId, input }: { teamId: string; input: UpdateOrgTeamInput }) =>
      repository.updateTeam(teamId, input),
    onSuccess: () => {
      toast.success(translator('org').t('teamPage.saved'));
      queryClient.invalidateQueries({ queryKey: orgTeamKeys.teams(orgId) });
    },
    onError: (error: Error) => toast.error(translator('org').t('teamPage.saveFailed', { message: error.message })),
  });
};

/**
 * Ce que la suppression d'une équipe emporterait (mig. 151). Lu à l'ouverture
 * de la modale seulement, jamais en arrière-plan : `staleTime: 0` parce qu'un
 * chiffre périmé annoncerait un transfert qui n'est plus le bon.
 */
export const useTeamDeletionImpact = (teamId: string | null) => {
  const repository = useRepo();
  return useQuery({
    queryKey: orgTeamKeys.deletionImpact(teamId ?? ''),
    queryFn: () => repository.getDeletionImpact(teamId as string),
    enabled: !!teamId,
    staleTime: 0,
  });
};

export const useDeleteOrgTeam = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: (input: DeleteTeamInput) => repository.deleteTeam(input),
    onSuccess: () => {
      toast.success(translator('errors').t('success.teamDeleted'));
      queryClient.invalidateQueries({ queryKey: orgTeamKeys.teams(orgId) });
      queryClient.invalidateQueries({ queryKey: orgTeamKeys.members(orgId) });
      // Les projets et les OKR ont changé d'équipe : leurs listes aussi.
      queryClient.invalidateQueries({ queryKey: teamProjectKeys.projects(orgId) });
      queryClient.invalidateQueries({ queryKey: teamOkrKeys.list(orgId) });
    },
    onError: (error: Error) => toast.error(translator('errors').t('mutation.deleteTeam', { message: error.message })),
  });
};

/**
 * `bulk` : l'appelant fait partie d'un lot (actions groupées de l'annuaire) et
 * affiche UN toast récapitulatif. Sans ce drapeau, cinquante échecs donnaient
 * cinquante toasts.
 */
interface TeamMemberVariables {
  teamId: string;
  userId: string;
  bulk?: boolean;
}

export const useAddTeamMember = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: ({ teamId, userId }: TeamMemberVariables) =>
      repository.addTeamMember(teamId, orgId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgTeamKeys.members(orgId) });
    },
    onError: (error: Error, variables) => {
      if (variables.bulk) return;
      toast.error(translator('errors').t('mutation.addTeamMember', { message: error.message }));
    },
  });
};

export const useRemoveTeamMember = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: ({ teamId, userId }: TeamMemberVariables) =>
      repository.removeTeamMember(teamId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgTeamKeys.members(orgId) });
    },
    onError: (error: Error, variables) => {
      if (variables.bulk) return;
      toast.error(translator('errors').t('mutation.removeMember', { message: error.message }));
    },
  });
};

/**
 * Nomme ou révoque le responsable d'une équipe (mig. 107).
 *
 * L'échec le plus probable n'est pas technique mais un refus de la RLS
 * (l'appelant n'est ni admin ni responsable de cette équipe) : le message doit
 * donc rester lisible pour un utilisateur, pas parler de policy.
 */
export const useSetTeamLead = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: ({ teamId, userId, isLead }: { teamId: string; userId: string; isLead: boolean }) =>
      repository.setTeamLead(teamId, userId, isLead),
    onSuccess: (_data, { isLead }) => {
      queryClient.invalidateQueries({ queryKey: orgTeamKeys.members(orgId) });
      toast.success(
        translator('org').t(isLead ? 'teams.leadNamed' : 'teams.leadRemoved'),
      );
    },
    onError: (error: Error) =>
      toast.error(translator('org').t('teams.leadFailed', { message: error.message })),
  });
};
