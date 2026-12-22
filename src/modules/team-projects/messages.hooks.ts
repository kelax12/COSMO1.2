// ═══════════════════════════════════════════════════════════════════
// TEAM-PROJECTS — hooks du chat de projet (mig. 220). Données : `messages.repository.ts`.
// ═══════════════════════════════════════════════════════════════════

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/lib/toast';
import { translator } from '@/i18n/useT';
import { teamProjectKeys } from './constants';
import { getProjectMessagesRepository } from '@/lib/repository.factory';

const messagesKey = (projectId: string) => [...teamProjectKeys.all, 'messages', projectId] as const;

export const useProjectMessages = (projectId: string | undefined) =>
  useQuery({
    queryKey: messagesKey(projectId ?? ''),
    queryFn: () => getProjectMessagesRepository().getProjectMessages(projectId as string),
    enabled: !!projectId,
    staleTime: 1000 * 10,
    // Pas de sondage (`polling.guard`) : la version d'origine
    // relisait le fil toutes les 20 s, en permanence, tant que la page projet
    // restait ouverte. Le fil se relit à l'ouverture, au retour sur l'onglet et
    // après chaque envoi. Un fil en direct passera par Realtime (publication
    // `supabase_realtime` + `REPLICA IDENTITY FULL`, absents de la mig. 220),
    // jamais par un intervalle.
    refetchOnWindowFocus: true,
  });

export const useAddProjectMessage = (orgId: string, projectId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => getProjectMessagesRepository().addProjectMessage(orgId, projectId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: messagesKey(projectId) }),
    onError: (error: Error) => toast.error(translator('errors').t('mutation.addComment', { message: error.message })),
  });
};

export const useDeleteProjectMessage = (projectId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getProjectMessagesRepository().deleteProjectMessage(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: messagesKey(projectId) }),
    onError: (error: Error) => toast.error(translator('errors').t('mutation.deleteComment', { message: error.message })),
  });
};

/** Nombre de messages non lus ; `null` si le suivi de lecture n'existe pas en base. */
export const useProjectUnread = (projectId: string) =>
  useQuery({
    queryKey: teamProjectKeys.unread(projectId),
    queryFn: () => getProjectMessagesRepository().getUnreadCount(projectId),
    // Suivi indisponible : ne pas redemander de la session.
    staleTime: (query) => (query.state.data === null ? Infinity : 1000 * 10),
    refetchOnWindowFocus: true,
  });

/** Sans toast : un repère de lecture qui échoue n'interrompt personne. */
export const useMarkProjectRead = (projectId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (upTo: string) => getProjectMessagesRepository().markRead(projectId, upTo),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamProjectKeys.unread(projectId) }),
  });
};
