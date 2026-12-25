// ═══════════════════════════════════════════════════════════════════
// Page Profil (mig. 270) : onglets Profil, Votre activité, Amis.
//
// Onglet Profil (lot 3) : lecture (grille du temps travaillé en tête,
// vitrine) et mode « Modifier ». Amis et profil d'un ami (lot 4). Votre
// activité, le rapport de la semaine sans partage (lot 5).
// Décisions : la proposition « menu compte et profil » (docs/propositions/), mig. 270.
// ═══════════════════════════════════════════════════════════════════
import React, { useRef, useState } from 'react';
import { NavLink, useParams } from 'react-router';
import { Camera } from 'lucide-react';
import { BackButton, MobileHeader } from '@/components/mobile';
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
import { useAvatarActions } from './settings/useAvatarUpload';

export type ProfileTab = 'profile' | 'activity' | 'friends';

const TABS: { tab: ProfileTab; to: string; key: 'tabs.profile' | 'tabs.activity' | 'tabs.friends' }[] = [
  { tab: 'profile', to: '/profile', key: 'tabs.profile' },
  { tab: 'activity', to: '/profile/activity', key: 'tabs.activity' },
  { tab: 'friends', to: '/profile/friends', key: 'tabs.friends' },
];

type OwnProfile = ReturnType<typeof useProfile>['data'];

/** Avatar du propriétaire : au survol, on change la photo (même chemin que les Paramètres). */
const EditableAvatar: React.FC = () => {
  const { t } = useT('settings');
  const { isDemo, updateDemoProfile } = useAuth();
  const { handleAvatarUpload } = useAvatarActions({ isDemo, updateDemoProfile, t });
  const input = useRef<HTMLInputElement>(null);
  return (
    <button
      type="button"
      onClick={() => input.current?.click()}
      aria-label={t('profile.changePhotoAria')}
      className="group/av relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
    >
      <UserAvatar size={64} />
      <span className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover/av:opacity-100 group-focus-visible/av:opacity-100 transition-opacity flex items-center justify-center">
        <Camera size={18} className="text-white" aria-hidden="true" />
      </span>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} tabIndex={-1} />
    </button>
  );
};

/** Identité : avatar, nom, @pseudo ; « Modifier » sur l'onglet Profil. */
const ProfileHeader: React.FC<{ profile: OwnProfile; canEdit: boolean; editing: boolean; onToggle: () => void }> = ({
  profile, canEdit, editing, onToggle,
}) => {
  const { t } = useT('profile');
  const { user } = useAuth();
  return (
    <header className="flex items-center gap-4 mb-5">
      {profile?.isOwner ? <EditableAvatar /> : <UserAvatar size={64} />}
      <div className="min-w-0 flex-1">
        <p className="text-lg font-semibold text-[rgb(var(--color-text-primary))] truncate">
          {user?.name ?? profile?.displayName ?? ''}
        </p>
        {profile?.username && (
          <p className="text-sm text-[rgb(var(--color-text-secondary))] truncate">@{profile.username}</p>
        )}
      </div>
      {canEdit && (
        <Button variant={editing ? 'default' : 'outline'} size="sm" onClick={onToggle}>
          {editing ? t('edit.done') : t('edit.start')}
        </Button>
      )}
    </header>
  );
};

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `px-3 py-2 -mb-px text-sm font-medium border-b-2 transition-colors ${
    isActive
      ? 'border-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-text-primary))]'
      : 'border-transparent text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-text-primary))]'
  }`;

const ProfileTabs: React.FC = () => {
  const { t } = useT('profile');
  return (
    <nav className="flex gap-1 border-b border-[rgb(var(--color-border))] mb-5" aria-label={t('tabs.label')}>
      {TABS.map(({ tab: id, to, key }) => (
        <NavLink key={id} to={to} end className={tabClass}>
          {t(key)}
        </NavLink>
      ))}
    </nav>
  );
};

/** Onglet Profil : chargement, erreur, grille en tête (maquettes 408, 409), vitrine ou édition. */
const OwnProfileTab: React.FC<{ query: ReturnType<typeof useProfile>; editing: boolean }> = ({ query, editing }) => {
  const { t } = useT('profile');
  const { data: profile, isLoading, isError } = query;
  return (
    <>
      {isLoading && <p className="text-sm text-[rgb(var(--color-text-muted))] py-8 text-center">{t('page.loading')}</p>}
      {(isError || (!isLoading && !profile)) && (
        <p className="text-sm text-[rgb(var(--color-text-secondary))] py-8 text-center">{t('page.error')}</p>
      )}
      {profile && (
        <div className="space-y-4">
          {profile.workTime && <WorkTimeGrid workTime={profile.workTime} />}
          {editing ? <ProfileEditPanel profile={profile} /> : <ProfileShowcase profile={profile} />}
        </div>
      )}
      <UsernameDialog open={!!profile?.isOwner && !profile.username} onDone={() => undefined} />
    </>
  );
};

const ProfilePage: React.FC<{ tab: ProfileTab }> = ({ tab }) => {
  const { t } = useT('profile');
  const { user } = useAuth();
  const query = useProfile(user ? { userId: user.id } : null);
  const [editing, setEditing] = useState(false);
  // `/profile/friends/:userId` : profil d'un ami, à la place de son propre en-tête.
  const { userId: friendId } = useParams<{ userId?: string }>();

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-8">
      <MobileHeader leading={<BackButton />} title={t('page.title')} />
      <div className="mb-6 hidden md:block">
        <PageHeading variant="standard">{t('page.title')}</PageHeading>
      </div>
      {friendId ? (
        <FriendProfileView userId={friendId} />
      ) : (
        <>
          <ProfileHeader
            profile={query.data}
            canEdit={tab === 'profile' && !!query.data?.isOwner}
            editing={editing}
            onToggle={() => setEditing((v) => !v)}
          />
          <ProfileTabs />
          {tab === 'profile' && <OwnProfileTab query={query} editing={editing} />}
          {tab === 'activity' && <ActivityTab />}
          {tab === 'friends' && <FriendsTab />}
        </>
      )}
    </div>
  );
};

export default ProfilePage;
