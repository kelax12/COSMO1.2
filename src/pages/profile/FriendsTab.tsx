// ═══════════════════════════════════════════════════════════════════
// Onglet Amis du profil (mig. 270, lot 4, maquette 394).
//
// Champ d'ajout (e-mail OU `@pseudo`), demandes reçues, demandes envoyées,
// liste des amis ; un ami ouvre son profil. Amitié réciproque seule, pas de
// lien d'invitation, pas de blocage (décisions d'Axel). Les hooks sont ceux
// du module `friends` et de la boîte de réception : mêmes caches, mêmes
// compteurs.
// ═══════════════════════════════════════════════════════════════════
import React, { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import MemberAvatar from '@/components/organization/MemberAvatar';
import { useInboxItems } from '@/components/inbox/useInboxItems';
import { useT } from '@/i18n/useT';
import { normalizeApiError } from '@/lib/normalizeApiError';
import { toast } from '@/lib/toast';
import {
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useFriends,
  useRejectFriendRequest,
  useSendFriendRequest,
  useSentFriendRequests,
} from '@/modules/friends';
import { useSendFriendRequestByUsername } from '@/modules/profile';

const Card: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 sm:p-5">
    <h2 className="text-sm font-semibold text-[rgb(var(--color-text-primary))] mb-3">{title}</h2>
    {children}
  </section>
);

/** `@nom` ou un mot sans `@` = pseudo ; sinon une adresse e-mail. */
function parseFriendTarget(raw: string): { email: string } | { username: string } | null {
  const v = raw.trim();
  if (!v) return null;
  if (v.startsWith('@')) return v.length > 1 ? { username: v.slice(1) } : null;
  return v.includes('@') ? { email: v } : { username: v };
}

const AddFriend: React.FC = () => {
  const { t } = useT('profile');
  const [value, setValue] = useState('');
  const byEmail = useSendFriendRequest();
  const byUsername = useSendFriendRequestByUsername();
  const pending = byEmail.isPending || byUsername.isPending;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFriendTarget(value);
    if (!target) return;
    if ('email' in target) {
      // Le hook annonce lui-même le succès et l'échec (module friends).
      byEmail.mutate({ email: target.email }, { onSuccess: () => setValue('') });
    } else {
      byUsername.mutate(target.username, {
        onSuccess: () => { toast.success(t('friends.sent')); setValue(''); },
        onError: (err) => toast.error(normalizeApiError(err).message),
      });
    }
  };

  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t('friends.addPlaceholder')}
        aria-label={t('friends.addLabel')}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-background))] text-sm text-[rgb(var(--color-text-primary))] outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))]"
      />
      <Button type="submit" className="bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] hover:bg-[rgb(var(--color-accent-solid-hover))]" disabled={!parseFriendTarget(value) || pending}>{t('friends.add')}</Button>
    </form>
  );
};

const FriendsTab: React.FC = () => {
  const { t } = useT('profile');
  const { data: friends = [], isLoading } = useFriends();
  const { data: sent = [] } = useSentFriendRequests();
  const { incomingRequests } = useInboxItems();
  const accept = useAcceptFriendRequest();
  const reject = useRejectFriendRequest();
  const cancel = useCancelFriendRequest();
  const sentPending = sent.filter((r) => r.status === 'pending');

  return (
    <div className="space-y-4">
      <Card title={t('friends.addTitle')}>
        <AddFriend />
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
