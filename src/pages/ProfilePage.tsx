// ═══════════════════════════════════════════════════════════════════
// Page Profil (mig. 269) : onglets Profil, Votre activité, Amis.
//
// Onglet Profil (lot 3) : lecture (grille du temps travaillé en tête,
// vitrine) et mode « Modifier ». Amis et profil d'un ami (lot 4). Votre
// activité, le rapport de la semaine sans partage (lot 5).
// Proposition : docs/propositions/2026-11-29-menu-compte-et-profil.md.
// ═══════════════════════════════════════════════════════════════════
import React, { useState } from 'react';
import { NavLink, useParams } from 'react-router';
import { MobileHeader } from '@/components/mobile';
import { Button } from '@/components/ui/button';
import { PageHeading } from '@/components/ui/typography';
import UserAvatar from '@/components/UserAvatar';
import { useT } from '@/i18n/useT';
import { useAuth } from '@/modules/auth/AuthContext';
import { useProfile } from '@/modules/profile';
import ActivityTab from './profile/ActivityTab';
import FriendProfileView from './profile/FriendProfileView';
import FriendsTab from './profile/FriendsTab';
import ProfileEditPanel from './profile/ProfileEditPanel';
import ProfileShowcase from './profile/ProfileShowcase';
import UsernameDialog from './profile/UsernameDialog';
import WorkTimeGrid from './profile/WorkTimeGrid';

export type ProfileTab = 'profile' | 'activity' | 'friends';

const TABS: { tab: ProfileTab; to: string; key: 'tabs.profile' | 'tabs.activity' | 'tabs.friends' }[] = [
  { tab: 'profile', to: '/profile', key: 'tabs.profile' },
  { tab: 'activity', to: '/profile/activity', key: 'tabs.activity' },
  { tab: 'friends', to: '/profile/friends', key: 'tabs.friends' },
];

const ProfilePage: React.FC<{ tab: ProfileTab }> = ({ tab }) => {
  const { t } = useT('profile');
  const { user } = useAuth();
  const { data: profile, isLoading, isError } = useProfile(user ? { userId: user.id } : null);
  const [editing, setEditing] = useState(false);
  // `/profile/friends/:userId` : profil d'un ami, à la place de son propre en-tête.
  const { userId: friendId } = useParams<{ userId?: string }>();

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-8">
      <MobileHeader title={t('page.title')} />
      <div className="mb-6 hidden md:block">
        <PageHeading variant="standard">{t('page.title')}</PageHeading>
      </div>

      {friendId ? <FriendProfileView userId={friendId} /> : (<>
      {/* Identité : avatar, nom, @pseudo ; « Modifier » sur l'onglet Profil. */}
      <header className="flex items-center gap-4 mb-5">
        <UserAvatar size={64} />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold text-[rgb(var(--color-text-primary))] truncate">
            {user?.name ?? profile?.displayName ?? ''}
          </p>
          {profile?.username && (
            <p className="text-sm text-[rgb(var(--color-text-secondary))] truncate">@{profile.username}</p>
          )}
        </div>
        {tab === 'profile' && profile?.isOwner && (
          <Button variant={editing ? 'default' : 'outline'} size="sm" onClick={() => setEditing((v) => !v)}>
            {editing ? t('edit.done') : t('edit.start')}
          </Button>
        )}
      </header>

      <nav className="flex gap-1 border-b border-[rgb(var(--color-border))] mb-5" aria-label={t('tabs.label')}>
        {TABS.map(({ tab: id, to, key }) => (
          <NavLink
            key={id}
            to={to}
            end
            className={({ isActive }) =>
              `px-3 py-2 -mb-px text-sm font-medium border-b-2 transition-colors ${
                isActive
                  ? 'border-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-text-primary))]'
                  : 'border-transparent text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-text-primary))]'
              }`
            }
          >
            {t(key)}
          </NavLink>
        ))}
      </nav>

      {tab === 'profile' && (
        <>
          {isLoading && <p className="text-sm text-[rgb(var(--color-text-muted))] py-8 text-center">{t('page.loading')}</p>}
          {(isError || (!isLoading && !profile)) && (
            <p className="text-sm text-[rgb(var(--color-text-secondary))] py-8 text-center">{t('page.error')}</p>
          )}
          {profile && (
            <div className="space-y-4">
              {/* Maquettes 408, 409 : la grille en tête, pleine largeur. */}
              {profile.workTime && <WorkTimeGrid workTime={profile.workTime} />}
              {editing ? <ProfileEditPanel profile={profile} /> : <ProfileShowcase profile={profile} />}
            </div>
          )}
          <UsernameDialog open={!!profile?.isOwner && !profile.username} onDone={() => undefined} />
        </>
      )}
      {tab === 'activity' && <ActivityTab />}
      {tab === 'friends' && <FriendsTab />}
      </>)}
    </div>
  );
};

export default ProfilePage;
