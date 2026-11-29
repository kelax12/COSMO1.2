// ═══════════════════════════════════════════════════════════════════
// Mentions d'entreprise dans la boite de reception PERSO
//
// Source : les notifications d'entreprise (mig. 095), deja bornees au
// destinataire par la RLS (`recipient_id = auth.uid()`) et deja lues par
// `useOrgInbox` dans les deux modes. Aucune requete de plus : un selecteur.
//
// Seules les `mention` non lues entrent : la boite perso liste ce qui attend
// une reponse, pas l'historique (qui reste dans la cloche d'entreprise).
// ═══════════════════════════════════════════════════════════════════
import { useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { appModeStore } from '@/lib/app-mode.store';
import { useOrgInbox } from './inbox';
import { useMyOrganizations } from './hooks';
import { orgKeys, ORG_NOTIFICATIONS_STORAGE_KEY } from './constants';
import { readDemoNotifications, type OrgNotification } from './notifications';
import { markTaskNotificationsRead } from './notifications.repository';

export interface OrgMention {
  notification: OrgNotification;
  /** Espace d'origine : le nom de l'organisation, null si elle n'est plus lisible. */
  spaceName: string | null;
}

/** Garde les seules mentions non lues, la plus recente d'abord, avec leur espace. */
export const selectUnreadMentions = (
  notifications: readonly OrgNotification[],
  orgs: readonly { id: string; name: string }[],
): OrgMention[] => {
  const names = new Map(orgs.map((o) => [o.id, o.name]));
  return notifications
    .filter((n) => n.kind === 'mention' && n.readAt === null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((notification) => ({ notification, spaceName: names.get(notification.orgId) ?? null }));
};

export const useMyUnreadMentions = (): OrgMention[] => {
  const { data: inbox } = useOrgInbox();
  const { data: orgs } = useMyOrganizations();
  return useMemo(
    () => selectUnreadMentions(inbox?.notifications ?? [], orgs ?? []),
    [inbox, orgs],
  );
};

/** Marque lue une mention (toutes les notifications de sa tache, comme l'ouvrir). */
export const useMarkMentionRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ notification: { orgId, taskId } }: OrgMention) => {
      if (!taskId) return;
      if (appModeStore.isDemo) {
        const now = new Date().toISOString();
        const next = readDemoNotifications().map((n) =>
          n.orgId === orgId && n.taskId === taskId && n.readAt === null ? { ...n, readAt: now } : n,
        );
        localStorage.setItem(ORG_NOTIFICATIONS_STORAGE_KEY, JSON.stringify(next));
        return;
      }
      await markTaskNotificationsRead(orgId, taskId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgKeys.inbox() });
    },
  });
};
