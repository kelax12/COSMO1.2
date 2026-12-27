// ═══════════════════════════════════════════════════════════════════
// Le flux de la boîte de réception : chaque source en attente devient une
// `InboxFeedItem`, et `respond` y répond derrière une fenêtre d'annulation.
//
// Sorti de `InboxMenu`, qui ne garde que la bulle (position, onglets, amis).
// Les mutations vivent ici, seul endroit qui sait ce qu'une réponse
// invalide comme cache (refuser une tâche invalide la liste des tâches).
// ═══════════════════════════════════════════════════════════════════
import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { getDateLocale } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { useIsDemo } from '@/lib/app-mode.store';
import { acknowledgeShare } from '@/lib/acknowledged-shares';
import { showUndoToast } from '@/lib/undo-toast';
import { toast } from '@/lib/toast';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  useAcceptFriendRequest,
  useAcceptSharedList,
  useAcceptSharedTask,
  useFriends,
  useRefuseSharedList,
  useRejectFriendRequest,
  useUnshareTask,
  type SharedListGrant,
} from '@/modules/friends';
import {
  useActiveOrganization,
  useDismissOrgRemovalNotice,
  useMarkMentionRead,
  useMyUnreadMentions,
  useOrgMembers,
  useRespondJoinRequest,
  useRespondOrgInvitation,
} from '@/modules/organizations';
import { taskKeys, type Task } from '@/modules/tasks';
import { useCategories } from '@/modules/categories';
import { notificationTarget } from '@/components/organization/notification-target';
import { prettyName } from './helpers';
import { UNDO_MS, sortFeed, type InboxFeedItem } from './feed';
import { useInboxItems } from './useInboxItems';

export function useInboxFeed() {
  const ov = useT('overlays');
  const ovOrg = useT('org');
  const { t: tTasks } = useT('tasks');
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isDemo = useIsDemo();
  const { incomingRequests, tasksToAccept, incomingLists, pendingJoinRequests, orgInvitations, removalNotices, total } =
    useInboxItems();
  const { data: friends = [] } = useFriends();
  const mentions = useMyUnreadMentions();
  const navigate = useNavigate();
  // Nom et photo de qui mentionne : lisibles pour l'espace ouvert seulement.
  const { activeOrg, setActiveOrgId } = useActiveOrganization();
  const { data: members = [] } = useOrgMembers(mentions.length > 0 ? activeOrg?.id : undefined);
  // Nom de catégorie ; celle d'un ami n'est pas lisible ici : on l'omet plutôt
  // que d'afficher son identifiant.
  const { data: categories = [] } = useCategories();
  const acceptFriendMutation = useAcceptFriendRequest();
  const rejectFriendMutation = useRejectFriendRequest();
  const unshareTaskMutation = useUnshareTask();
  const acceptSharedTaskMutation = useAcceptSharedTask();
  const acceptSharedListMutation = useAcceptSharedList();
  const refuseSharedListMutation = useRefuseSharedList();
  const respondJoinRequestMutation = useRespondJoinRequest();
  const respondOrgInvitationMutation = useRespondOrgInvitation();
  const dismissRemovalMutation = useDismissOrgRemovalNotice();
  const markMentionRead = useMarkMentionRead();

  // Réponses en attente d'exécution (fenêtre d'annulation) et lignes masquées.
  const pendingRef = useRef(new Map<string, { timer: number; run: () => void }>());
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  // Résout l'ami partageur d'une tâche reçue (pour son avatar/nom).
  // Prod : la tâche appartient au partageur → `task.userId` = son auth.uid.
  // Démo : on retombe sur le nom stocké (`task.sharedBy`).
  const sharerOf = (task: Task): { name: string; avatar?: string } | undefined =>
    (task.userId ? friends.find((f) => f.userId === task.userId) : undefined) ??
    (task.sharedBy ? friends.find((f) => f.name === task.sharedBy) : undefined);

  // Résout l'ami partageur d'une LISTE reçue. Prod : grant.sharedBy = auth.uid
  // du partageur (match friend.userId) ; démo : id de ligne friends.
  const listSharerOf = (grant: SharedListGrant): { name: string; avatar?: string } | undefined =>
    friends.find((f) => f.userId === grant.sharedBy || f.id === grant.sharedBy);

  // Une réponse encore dans sa fenêtre d'annulation part quand même si le
  // composant disparaît (changement de page) : quitter n'est pas annuler.
  useEffect(() => {
    const pending = pendingRef.current;
    return () => {
      for (const { timer, run } of [...pending.values()]) { window.clearTimeout(timer); run(); }
    };
  }, []);

  // ── Handlers ───────────────────────────────────────────────────────────
  const handleAcceptFriend = (id: string) => {
    acceptFriendMutation.mutate(id);
  };
  const handleRejectFriend = (id: string) => {
    rejectFriendMutation.mutate(id);
  };

  const handleAcceptTask = (task: Task) => {
    // Accepter : l'accès est déjà accordé via shared_tasks ; on persiste
    // l'acceptation (accepted_at) pour que le PROPRIÉTAIRE voie « accepté » au
    // lieu de « Envoyé ». La tâche reste dans la to-do, sort de la boîte.
    if (isDemo) acknowledgeShare(user?.id, task.id);
    else acceptSharedTaskMutation.mutate(task.id);
  };
  const handleRejectTask = (task: Task) => {
    if (!user?.id) return;
    // Refuser = supprimer la grant shared_tasks (l'utilisateur perd l'accès →
    // la tâche disparaît de sa to-do).
    if (isDemo) {
      acknowledgeShare(user.id, task.id);
    }
    unshareTaskMutation.mutate(
      { taskId: task.id, friendId: user.id },
      {
        onSuccess: () => {
          // Invalide la liste de tâches : sans la grant, la RLS ne renvoie plus
          // cette tâche au destinataire.
          queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
        },
      }
    );
  };

  // Accepter une liste : la mutation matérialise la liste + ses tâches chez le
  // destinataire (copy-on-accept) puis marque la grant acceptée. Refuser :
  // supprime la grant.
  const handleAcceptList = (grant: SharedListGrant) => {
    acceptSharedListMutation.mutate(grant);
  };
  const handleRejectList = (grant: SharedListGrant) => {
    refuseSharedListMutation.mutate(grant.id);
  };

  const handleRespondJoin = (requestId: string, accept: boolean) => {
    respondJoinRequestMutation.mutate({ requestId, accept });
  };

  const accept = tTasks('inbox.accept');
  const refuse = tTasks('inbox.refuse');
  const fmtDeadline = (d?: string) => {
    const t = d ? Date.parse(d) : NaN;
    return Number.isFinite(t) ? format(t, 'EEE d MMM', { locale: getDateLocale() }) : undefined;
  };

  const allFeed: InboxFeedItem[] = sortFeed([
    ...incomingRequests.map((req): InboxFeedItem => {
      const name = req.senderName || prettyName(req.senderEmail) || '';
      return {
        key: `friend:${req.id}`, source: 'friends', at: req.sentAt, actor: name, avatar: req.senderAvatar,
        verb: ov.t('inbox.verbFriend'), meta: req.senderEmail,
        primary: { label: accept, aria: tTasks('inbox.acceptNamed', { name }) },
        secondary: { label: refuse, aria: tTasks('inbox.refuseNamed', { name }) },
        doneMessage: (ok) => ov.t(ok ? 'inbox.friendAccepted' : 'inbox.requestRefused'),
        respond: (ok) => (ok ? handleAcceptFriend(req.id) : handleRejectFriend(req.id)),
      };
    }),
    ...tasksToAccept.map((task): InboxFeedItem => ({
      key: `task:${task.id}`, source: 'shares', at: task.createdAt,
      actor: sharerOf(task)?.name ?? task.sharedBy ?? tTasks('inbox.anonymousSharer'),
      avatar: sharerOf(task)?.avatar,
      verb: ov.t('inbox.verbTask'), object: task.name, objectKind: 'task',
      detail: {
        deadline: fmtDeadline(task.deadline),
        category: categories.find((c) => c.id === task.category)?.name,
        priority: task.priority, description: task.description || undefined,
      },
      primary: { label: accept, aria: tTasks('inbox.acceptTask', { name: task.name }) },
      secondary: { label: refuse, aria: tTasks('inbox.refuseTask', { name: task.name }) },
      doneMessage: (ok) => tTasks(ok ? 'toast.accepted' : 'toast.refused'),
      respond: (ok) => (ok ? handleAcceptTask(task) : handleRejectTask(task)),
    })),
    ...incomingLists.map((grant): InboxFeedItem => ({
      key: `list:${grant.id}`, source: 'shares',
      actor: listSharerOf(grant)?.name ?? grant.sharedByName ?? tTasks('inbox.anonymousSharer'),
      avatar: listSharerOf(grant)?.avatar,
      verb: ov.t('inbox.verbList'), object: grant.name, objectKind: 'list',
      meta: ov.tp('inbox.taskCount', grant.tasks.length),
      primary: { label: accept, aria: tTasks('inbox.acceptList', { name: grant.name }) },
      secondary: { label: refuse, aria: tTasks('inbox.refuseList', { name: grant.name }) },
      doneMessage: (ok) => (ok ? tTasks('toast.accepted') : tTasks('toast.listRefused')),
      respond: (ok) => (ok ? handleAcceptList(grant) : handleRejectList(grant)),
    })),
    ...orgInvitations.map((inv): InboxFeedItem => ({
      key: `invite:${inv.id}`, source: 'org', at: inv.createdAt, actor: inv.inviterName || ov.t('inbox.someone'),
      verb: ov.t('inbox.verbOrgInvite', { org: inv.orgName }),
      primary: { label: ov.t('inbox.join'), aria: ovOrg.t('inviteJoin.inboxAccept', { org: inv.orgName }) },
      secondary: { label: refuse, aria: ovOrg.t('inviteJoin.inboxRefuse', { org: inv.orgName }) },
      doneMessage: (ok) => ov.t(ok ? 'inbox.doneAccepted' : 'inbox.doneRefused'),
      respond: (ok) => respondOrgInvitationMutation.mutate({ invitationId: inv.id, accept: ok }),
    })),
    ...pendingJoinRequests.map((req): InboxFeedItem => {
      const name = req.requesterName || ov.t('inbox.someone');
      return {
        key: `join:${req.id}`, source: 'org', at: req.requestedAt, actor: name, avatar: req.requesterAvatar,
        verb: ov.t('inbox.verbJoin'), meta: req.requesterEmail,
        primary: { label: ov.t('inbox.approve'), aria: ov.t('inbox.acceptJoin', { name }) },
        secondary: { label: refuse, aria: ov.t('inbox.refuseJoin', { name }) },
        doneMessage: (ok) => ov.t(ok ? 'inbox.doneAccepted' : 'inbox.doneRefused'),
        respond: (ok) => handleRespondJoin(req.id, ok),
      };
    }),
    ...removalNotices.map((n): InboxFeedItem => ({
      key: `removal:${n.id}`, source: 'org', at: n.createdAt, actor: n.orgName,
      verb: ov.t('inbox.verbRemoved'),
      meta: n.actorName ? ovOrg.t('inviteJoin.removedBy', { name: n.actorName }) : undefined,
      primary: { label: ovOrg.t('inviteJoin.removedDismiss'), aria: ovOrg.t('inviteJoin.removedBody', { org: n.orgName }) },
      doneMessage: () => ov.t('inbox.doneDismissed'),
      respond: () => dismissRemovalMutation.mutate(n.id),
    })),
    ...mentions.map((m): InboxFeedItem => {
      const space = m.spaceName ?? ov.t('inbox.mentionUnknownSpace');
      const n = m.notification;
      const author = n.orgId === activeOrg?.id ? members.find((x) => x.userId === n.actorId) : undefined;
      return {
        key: `mention:${m.notification.id}`, source: 'org', at: m.notification.createdAt,
        actor: author?.displayName ?? ov.t('inbox.mentionActor'), avatar: author?.avatar, anonymous: !author,
        open: () => {
          markMentionRead.mutate(m);
          // La fiche s'ouvre dans l'espace de la mention, pas dans celui du moment.
          if (n.orgId !== activeOrg?.id) setActiveOrgId(n.orgId);
          const target = notificationTarget(n);
          if (target) navigate(target.to, { state: target.state });
        },
        verb: ov.t('inbox.verbMention'), badge: space,
        testId: 'inbox-mention',
        primary: m.notification.taskId
          ? { label: ov.t('inbox.mentionMarkRead'), aria: ov.t('inbox.mentionMarkReadAria', { space }) }
          : undefined,
        doneMessage: () => ov.t('inbox.doneDismissed'),
        respond: () => markMentionRead.mutate(m),
      };
    }),
  ]);
  const feed = allFeed.filter((i) => !hidden.has(i.key));

  // Répondre : la ligne sort tout de suite, la mutation part après UNDO_MS
  // sauf « Annuler ». Une ligne rendue visible par l'annulation revient intacte.
  const respond = (batch: { item: InboxFeedItem; accept: boolean }[]) => {
    if (!batch.length) return;
    const keys = batch.map((b) => b.item.key);
    setHidden((h) => new Set([...h, ...keys]));
    for (const { item, accept: ok } of batch) {
      const run = () => {
        pendingRef.current.delete(item.key);
        item.respond(ok);
        // Échec : la source n'a pas bougé, la ligne doit revenir.
        window.setTimeout(() => setHidden((h) => { const n = new Set(h); n.delete(item.key); return n; }), 8000);
      };
      pendingRef.current.set(item.key, { timer: window.setTimeout(run, UNDO_MS), run });
    }
    const message = batch.length > 1
      ? ov.tp('inbox.doneMany', batch.length)
      : batch[0].item.doneMessage(batch[0].accept);
    showUndoToast(message, () => {
      // Réponse déjà partie (page quittée pendant le délai) : le dire, ne pas
      // faire croire qu'elle est annulée.
      if (!keys.some((k) => pendingRef.current.has(k))) {
        toast.info(ov.t('inbox.undoTooLate'));
        return;
      }
      for (const k of keys) {
        const p = pendingRef.current.get(k);
        if (p) { window.clearTimeout(p.timer); pendingRef.current.delete(k); }
      }
      setHidden((h) => { const n = new Set(h); keys.forEach((k) => n.delete(k)); return n; });
    }, { duration: UNDO_MS });
  };


  return {
    feed,
    /** Compte du bouton : ce qui est encore affiché (réponses en cours retirées). */
    total: Math.max(0, total - (allFeed.length - feed.length)),
    respond,
  };
}
