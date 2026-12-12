// ═══════════════════════════════════════════════════════════════════
// Profil d'un ami (mig. 269, lot 4, maquette 395).
//
// Ce qu'il a rendu visible à ses amis (`get_profile` décide), les tâches
// partagées entre nous, « Retirer l'ami ». Consultation seule.
// Route : `/profile/friends/:userId` (id de compte, ou id de ligne en démo).
// ═══════════════════════════════════════════════════════════════════
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import MemberAvatar from '@/components/organization/MemberAvatar';
import RemoveFriendConfirm from '@/components/RemoveFriendConfirm';
import { useFriendTaskLinks } from '@/components/friends/useFriendTaskLinks';
import { useT } from '@/i18n/useT';
import { toast } from '@/lib/toast';
import { useFriends, useRemoveFriend } from '@/modules/friends';
import { useProfile } from '@/modules/profile';
import ProfileShowcase from './ProfileShowcase';
import WorkTimeGrid from './WorkTimeGrid';

const FriendProfileView: React.FC<{ userId: string }> = ({ userId }) => {
  const { t } = useT('profile');
  const ov = useT('overlays');
  const navigate = useNavigate();
  const { data: friends = [] } = useFriends();
  const friend = friends.find((f) => f.userId === userId || f.id === userId);
  const { data: profile, isLoading } = useProfile({ userId });
  const links = useFriendTaskLinks(friend ? friend.id : null);
  const removeFriend = useRemoveFriend();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const name = profile?.displayName ?? friend?.name ?? '';
  const shared = [...links.ownedShared, ...links.received];

  const confirmRemove = () => {
    if (!friend) return;
    setConfirmOpen(false);
    removeFriend.mutate(friend.id, {
      onSuccess: () => {
        toast.success(ov.t('inbox.removedFriend', { name: friend.name }));
        navigate('/profile/friends');
      },
    });
  };

  return (
    <div className="space-y-4">
      <Link to="/profile/friends" className="inline-flex items-center gap-1 text-sm text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-text-primary))]">
        <ChevronLeft size={16} aria-hidden="true" />
        {t('tabs.friends')}
      </Link>

      {isLoading && <p className="text-sm text-[rgb(var(--color-text-muted))] py-8 text-center">{t('page.loading')}</p>}
      {!isLoading && !profile && (
        <p className="text-sm text-[rgb(var(--color-text-secondary))] py-8 text-center">{t('friend.notFound')}</p>
      )}

      {profile && (
        <>
          <header className="flex items-center gap-4">
            <MemberAvatar avatar={profile.avatarUrl ?? friend?.avatar} name={name} colorKey={userId} size={64} />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold text-[rgb(var(--color-text-primary))] truncate">{name}</p>
              {profile.username && (
                <p className="text-sm text-[rgb(var(--color-text-secondary))] truncate">@{profile.username}</p>
              )}
            </div>
            {friend && (
              <Button variant="outline" size="sm" onClick={() => setConfirmOpen(true)} disabled={removeFriend.isPending}>
                {t('friend.remove')}
              </Button>
            )}
          </header>

          {profile.workTime && <WorkTimeGrid workTime={profile.workTime} />}
          <ProfileShowcase profile={profile} />

          {shared.length > 0 && (
            <section className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-[rgb(var(--color-text-primary))] mb-3">{t('friend.shared')}</h2>
              <ul className="divide-y divide-[rgb(var(--color-border-muted))]">
                {shared.map((task) => (
                  <li key={task.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                    <span className={`min-w-0 flex-1 text-sm truncate ${task.completed ? 'line-through text-[rgb(var(--color-text-muted))]' : 'text-[rgb(var(--color-text-primary))]'}`}>
                      {task.name}
                    </span>
                    <span className="shrink-0 text-xs text-[rgb(var(--color-text-muted))]">
                      {links.ownedShared.includes(task) ? t('friend.sharedByMe') : t('friend.sharedWithMe')}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <RemoveFriendConfirm
        open={confirmOpen}
        friendName={friend?.name}
        ownedSharedTasks={links.ownedShared.map((x) => x.name)}
        receivedSharedTasks={links.received.map((x) => x.name)}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={confirmRemove}
      />
    </div>
  );
};

export default FriendProfileView;
