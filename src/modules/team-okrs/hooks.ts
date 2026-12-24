// ═══════════════════════════════════════════════════════════════════
// TEAM-OKRS MODULE - React Query hooks
// ═══════════════════════════════════════════════════════════════════

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/lib/toast';
import { getTeamOKRsRepository } from '@/lib/repository.factory';
import { validateAsync } from '@/lib/validation/lazy';
import { teamOkrKeys } from './constants';
import type { ProjectHealth } from './execution.types';
import type {
  CreateTeamOKRInput,
  UpdateTeamOKRInput,
  UpdateTeamKRInput,
  SyncTeamKRInput,
  TeamOKR,
} from './types';
import { translator } from '@/i18n/useT';

const useRepo = () => getTeamOKRsRepository();

/**
 * OKR d'équipe.
 *
 * `live` distingue les deux usages, exactement comme `useTeamTasks` et
 * `useOrgMembers` — et pour la même raison : ce hook est monté par
 * `CommandPalette`, une surface PERMANENTE. Un `refetchInterval` inconditionnel
 * faisait donc payer à tout membre d'une organisation une lecture org-wide
 * toutes les 30 s, sur TOUTES les pages, sans que personne ne regarde les OKR.
 */
export const useTeamOKRs = (
  orgId: string | undefined,
  options?: { live?: boolean },
) => {
  const repository = useRepo();
  return useQuery({
    queryKey: teamOkrKeys.list(orgId ?? ''),
    queryFn: () => repository.getAll(orgId as string),
    enabled: !!orgId,
    ...(options?.live ? { refetchInterval: 30_000 } : {}),
    staleTime: 1000 * 60 * 2,
    // Donnée partagée : au retour sur l'onglet, on resynchronise (reco #12).
    refetchOnWindowFocus: true,
  });
};

/**
 * OKR d'équipe de PLUSIEURS organisations (mode perso : OKR pro de toutes
 * mes entreprises). Chaque liste passe par `fetchQuery` sur la clé de
 * `useTeamOKRs` : le cache par organisation reste partagé.
 *
 * UNE requête, pas `useQueries` : ce dernier tire `QueriesObserver` dans le
 * lot `vendor-query`, sur le CHEMIN CRITIQUE de tout visiteur (+3 ko bruts
 * mesurés), pour une seule section qui s'en sert. Même
 * arbitrage que `useGroupEventsWindow` (module events).
 */
export const useTeamOKRsAcrossOrgs = (orgIds: string[]) => {
  const repository = useRepo();
  const queryClient = useQueryClient();
  const ids = [...orgIds].sort();
  const query = useQuery({
    queryKey: [...teamOkrKeys.all, 'across', ids.join(',')] as const,
    queryFn: async () => {
      // `allSettled` : une organisation qui refuse ne vide pas les autres.
      const lists = await Promise.allSettled(ids.map((orgId) => queryClient.fetchQuery({
        queryKey: teamOkrKeys.list(orgId),
        queryFn: () => repository.getAll(orgId),
        staleTime: 1000 * 60 * 2,
      })));
      return lists.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    },
    enabled: ids.length > 0,
    staleTime: 1000 * 60 * 2,
  });
  return query.data ?? [];
};

export const useCreateTeamOKR = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: async (input: CreateTeamOKRInput) => {
      const valid = await validateAsync('teamOkr.create', input);
      return repository.create(orgId, valid as CreateTeamOKRInput);
    },
    onSuccess: () => {
      toast.success(translator('errors').t('success.objectiveCreated'));
      queryClient.invalidateQueries({ queryKey: teamOkrKeys.list(orgId) });
    },
    onError: (error: Error) => toast.error(translator('errors').t('mutation.createObjective', { message: error.message })),
  });
};

/** Édition complète d'un OKR, méta et KR dans la même écriture. */
export const useEditTeamOKR = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: async ({
      okrId,
      meta,
      keyResults,
      openedKrValues,
    }: {
      okrId: string;
      meta: UpdateTeamOKRInput;
      keyResults: SyncTeamKRInput[];
      openedKrValues?: Record<string, number>;
    }) => {
      const validMeta = await validateAsync('teamOkr.update', meta);
      await repository.update(okrId, { ...(validMeta as UpdateTeamOKRInput), keyResults, openedKrValues });
    },
    onSuccess: () => toast.success(translator('errors').t('success.objectiveUpdated')),
    // Aussi après un refus : la liste doit montrer ce qui a changé ailleurs.
    onSettled: () => queryClient.invalidateQueries({ queryKey: teamOkrKeys.list(orgId) }),
    onError: (error: Error) => toast.error(translator('errors').t('mutation.updateObjective', { message: error.message })),
  });
};

/** Santé déclarée d'un objectif (mig. 273). */
export const useSetTeamOKRHealth = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: ({ okrId, health }: { okrId: string; health: ProjectHealth }) => repository.setHealth(okrId, health),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamOkrKeys.list(orgId) }),
    onError: (error: Error) => toast.error(translator('errors').t('mutation.updateObjective', { message: error.message })),
  });
};

/**
 * « Supprimer » met l'objectif à la CORBEILLE (mig. 193) : 30 jours pour le
 * restaurer, KR, points d'étape et liens de projets compris.
 */
export const useDeleteTeamOKR = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: (okrId: string) => repository.remove(okrId),
    onSuccess: () => {
      toast.success(translator('errors').t('success.objectiveTrashed'));
      queryClient.invalidateQueries({ queryKey: teamOkrKeys.list(orgId) });
      queryClient.invalidateQueries({ queryKey: teamOkrKeys.trash(orgId) });
    },
    onError: (error: Error) => toast.error(translator('errors').t('mutation.deleteTeamObjective', { message: error.message })),
  });
};

export const useTeamOKRTrash = (orgId: string | undefined, options?: { enabled?: boolean }) => {
  const repository = useRepo();
  return useQuery({
    queryKey: teamOkrKeys.trash(orgId ?? ''),
    queryFn: () => repository.getTrash(orgId as string),
    enabled: !!orgId && (options?.enabled ?? true),
    staleTime: 1000 * 30,
  });
};

export const useRestoreTeamOKR = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: (okrId: string) => repository.restore(okrId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamOkrKeys.list(orgId) });
      queryClient.invalidateQueries({ queryKey: teamOkrKeys.trash(orgId) });
    },
    onError: (error: Error) => toast.error(translator('errors').t('mutation.restoreTeamOkr', { message: error.message })),
  });
};

/** Suppression définitive depuis la corbeille (admin). */
export const usePurgeTeamOKR = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  return useMutation({
    mutationFn: (okrId: string) => repository.purge(okrId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamOkrKeys.trash(orgId) }),
    onError: (error: Error) => toast.error(translator('errors').t('mutation.trashTeamOkr', { message: error.message })),
  });
};

export const useUpdateTeamKR = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = useRepo();
  const queryKey = teamOkrKeys.list(orgId);
  return useMutation({
    // En file : la seconde saisie compare la base à la valeur posée par la première.
    scope: { id: `team-kr-${orgId}` },
    mutationFn: async ({ krId, input, seenValue }: { krId: string; input: UpdateTeamKRInput; seenValue?: number }) => {
      const valid = await validateAsync('teamKr.update', input);
      return repository.updateKeyResult(krId, valid as UpdateTeamKRInput, seenValue);
    },
    // La carte rend `seenValue` depuis ce cache : sans cette pose, deux saisies
    // rapprochées d'une même personne se prendraient pour un conflit.
    onMutate: async ({ krId, input: { currentValue } }) => {
      if (currentValue === undefined) return;
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<TeamOKR[]>(queryKey, (okrs) => okrs?.map((okr) => ({
        ...okr,
        keyResults: okr.keyResults.map((kr) => (kr.id === krId ? { ...kr, currentValue } : kr)),
      })));
    },
    onError: (error: Error) => toast.error(translator('errors').t('mutation.updateKeyResult', { message: error.message })),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
};
