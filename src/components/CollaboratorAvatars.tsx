import React from 'react';
import { useNavigate } from 'react-router';
import { Friend } from '@/modules/friends';
import { Avatar, AvatarFallback, AvatarImage, AvatarGroup, AvatarGroupCount } from './ui/avatar';
import { cn } from '@/lib/utils';
import { isImageAvatar, isEmojiAvatar } from '@/lib/avatar';

interface CollaboratorAvatarsProps {
  collaboratorIds?: string[];
  friends: Friend[];
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  maxVisible?: number;
  /**
   * Un clic sur l'avatar d'un ami ouvre son profil (mig. 270, lot 4). Le clic
   * ne remonte pas à la carte qui porte les avatars (elle ouvrirait la tâche).
   */
  openProfile?: boolean;
}

/**
 * Avatar cliquable vers le profil de l'ami (mig. 270, lot 4). Composant à part :
 * `useNavigate` n'est appelé que si `openProfile` est demandé, l'avatar seul
 * reste utilisable hors routeur. Le clic ne remonte pas à la carte (elle
 * ouvrirait la tâche), ni le pointeur (glisser-déposer).
 */
const ProfileAvatarButton: React.FC<{ friend: Friend; children: React.ReactNode }> = ({ friend, children }) => {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      aria-label={friend.name}
      className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        navigate(`/profile/friends/${encodeURIComponent(friend.userId ?? friend.id)}`);
      }}
    >
      {children}
    </button>
  );
};

const CollaboratorAvatars: React.FC<CollaboratorAvatarsProps> = ({
  collaboratorIds,
  friends,
  className,
  size = 'sm',
  maxVisible = 3,
  openProfile = false,
}) => {
  if (!collaboratorIds || collaboratorIds.length === 0) return null;

  // Masque les collaborateurs supprimés (id non résolu en ami) au lieu
  // d'afficher des initiales dérivées d'un UUID brut.
  const resolvedIds = collaboratorIds.filter((id) =>
    friends.some((f) => f.userId === id || f.id === id || f.name === id)
  );
  if (resolvedIds.length === 0) return null;

  // `lg` = size-9 (md) +70% de diamètre (36px → 61px) — TaskCard mobile
  // uniquement (redesign), aucun autre appelant n'utilise `lg`.
  const sizeClasses = size === 'sm' ? 'size-7 text-caption' : size === 'lg' ? 'size-[61px] text-sm' : 'size-9 text-xs';
  const visible = resolvedIds.slice(0, maxVisible);
  const overflow = resolvedIds.length - maxVisible;

  return (
    <AvatarGroup className={className}>
      {visible.map((name, index) => {
        const friend = friends.find(f => f.userId === name || f.id === name || f.name === name);
        // `name` est un identifiant : les initiales viennent du nom de l'ami.
        const initials = (friend?.name ?? name).split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

        const avatar = (
          <Avatar
            key={index}
            className={cn(sizeClasses)}
            title={friend?.name ?? name}
          >
            {isImageAvatar(friend?.avatar) ? (
              <AvatarImage src={friend?.avatar} alt={friend?.name ?? name} />
            ) : null}
            <AvatarFallback className="bg-muted text-muted-foreground font-bold">
              {isEmojiAvatar(friend?.avatar) ? (
                <span className={size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-2xl' : 'text-base'}>{friend?.avatar}</span>
              ) : (
                initials
              )}
            </AvatarFallback>
          </Avatar>
        );
        if (!openProfile || !friend) return avatar;
        return <ProfileAvatarButton key={index} friend={friend}>{avatar}</ProfileAvatarButton>;
      })}
      {overflow > 0 && (
        <AvatarGroupCount className={cn(sizeClasses)}>
          +{overflow}
        </AvatarGroupCount>
      )}
    </AvatarGroup>
  );
};

export default CollaboratorAvatars;
