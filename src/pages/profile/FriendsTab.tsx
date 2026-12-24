// ═══════════════════════════════════════════════════════════════════
// Onglet Amis du profil (mig. 270, lot 4, maquette 394).
//
// Champ d'ajout (e-mail OU `@pseudo`), demandes reçues, demandes envoyées,
// liste des amis ; un ami ouvre son profil. Amitié réciproque seule, pas de
// lien d'invitation, pas de blocage (décisions d'Axel). Les hooks sont ceux
// du module `friends` et de la boîte de réception : mêmes caches, mêmes
// compteurs.
// ═══════════════════════════════════════════════════════════════════
import React from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import AddFriendForm from '@/components/friends/AddFriendForm';
import MemberAvatar from '@/components/organization/MemberAvatar';
import { useInboxItems } from '@/components/inbox/useInboxItems';
import { useT } from '@/i18n/useT';
import {
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useFriends,
  useRejectFriendRequest,
  useSentFriendRequests,
} from '@/modules/friends';

const Card: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 sm:p-5">
    <h2 className="text-sm font-semibold text-[rgb(var(--color-text-primary))] mb-3">{title}</h2>
    {children}
  </section>
);

const FriendsTab: React.FC = () => {
  const { t } = useT('profile');
  const { data: friends = [], isLoading, isLoadingError, refetch } = useFriends();
  const { data: sent = [] } = useSentFriendRequests();
  const { incomingRequests } = useInboxItems();
  const accept = useAcceptFriendRequest();
  const reject = useRejectFriendRequest();
  const cancel = useCancelFriendRequest();
  const sentPending = sent.filter((r) => r.status === 'pending');

  return (
    <div className="space-y-4">
      <Card title={t('friends.addTitle')}>
        <AddFriendForm labels={{ placeholder: t('friends.addPlaceholder'), label: t('friends.addLabel'), submit: t('friends.add'), sent: t('friends.sent') }} />
      </Card>

      {incomingRequests.length > 0 && (
        <Card title={t('friends.incoming')}>
          <ul className="divide-y divide-[rgb(var(--color-border-muted))]">
            {incomingRequests.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <MemberAvatar avatar={r.senderAvatar} name={r.senderName ?? r.senderEmail} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[rgb(var(--color-text-primary))] truncate">{r.senderName ?? r.senderEmail}</p>
                  {r.senderName && <p className="text-xs text-[rgb(var(--color-text-muted))] truncate">{r.senderEmail}</p>}
                </div>
                <Button size="sm" variant="outline" onClick={() => reject.mutate(r.id)} disabled={reject.isPending}>
                  {t('friends.refuse')}
                </Button>
                <Button size="sm" className="bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] hover:bg-[rgb(var(--color-accent-solid-hover))]" onClick={() => accept.mutate(r.id)} disabled={accept.isPending}>
                  {t('friends.accept')}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={t('friends.listTitle')}>
        {isLoading ? (
          <p className="text-sm text-[rgb(var(--color-text-muted))]">{t('page.loading')}</p>
        ) : isLoadingError ? (
          <p role="alert" className="text-sm text-[rgb(var(--color-danger-text))]">
            {t('friends.loadFailed')}{' '}
            <button type="button" onClick={() => void refetch()} className="min-h-11 font-semibold underline">{t('friends.retry')}</button>
          </p>
        ) : friends.length === 0 ? (
          <p className="text-sm text-[rgb(var(--color-text-secondary))]">{t('friends.empty')}</p>
        ) : (
          <ul className="divide-y divide-[rgb(var(--color-border-muted))]">
            {friends.map((f) => (
              <li key={f.id}>
                <Link
                  to={`/profile/friends/${encodeURIComponent(f.userId ?? f.id)}`}
                  className="flex items-center gap-3 py-2.5 -mx-2 px-2 rounded-lg hover:bg-[rgb(var(--color-hover))] transition-colors"
                >
                  <MemberAvatar avatar={f.avatar} name={f.name} size={36} />
                  <span className="min-w-0 flex-1 text-sm font-medium text-[rgb(var(--color-text-primary))] truncate">{f.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {sentPending.length > 0 && (
        <Card title={t('friends.sentTitle')}>
          <ul className="divide-y divide-[rgb(var(--color-border-muted))]">
            {sentPending.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className="min-w-0 flex-1 text-sm text-[rgb(var(--color-text-primary))] truncate">{r.email}</span>
                <Button size="sm" variant="outline" onClick={() => cancel.mutate(r.id)} disabled={cancel.isPending}>
                  {t('friends.cancel')}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
};

export default FriendsTab;
