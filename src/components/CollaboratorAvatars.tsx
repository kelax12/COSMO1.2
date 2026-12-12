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
   * Un clic sur l'avatar d'un ami ouvre son profil (mig. 269, lot 4). Le clic
   * ne remonte pas à la carte qui porte les avatars (elle ouvrirait la tâche).
   */
  openProfile?: boolean;
}

const CollaboratorAvatars: React.FC<CollaboratorAvatarsProps> = ({
  collaboratorIds,
  friends,
  className,
  size = 'sm',
  maxVisible = 3,
  openProfile = false,
}) => {
  const navigate = useNavigate();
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
        const initials = name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

        const avatar = (
          <Avatar
            key={index}
            className={cn(sizeClasses)}
            title={friend?.name ?? name}
          >
            {isImageAvatar(friend?.avatar) ? (
              <AvatarImage src={friend?.avatar} alt={name} />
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
        return (
          <button
            key={index}
            type="button"
            aria-label={friend.name}
            className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/profile/friends/${encodeURIComponent(friend.userId ?? friend.id)}`);
            }}
          >
            {avatar}
          </button>
        );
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
