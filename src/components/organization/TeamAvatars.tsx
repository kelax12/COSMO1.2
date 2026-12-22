import type { OrgMember } from '@/modules/organizations';
import MemberAvatar from './MemberAvatar';

const SHOWN = 5;

/** Les visages d'une équipe, qui se chevauchent. Décoratif : le nombre et les noms sont écrits à côté. */
const TeamAvatars = ({ people, className = '' }: { people: OrgMember[]; className?: string }) => people.length === 0 ? null : (
  <span className={`flex -space-x-2 ${className}`} aria-hidden="true">
    {people.slice(0, SHOWN).map((m) => (
      <span key={m.userId} className="rounded-full ring-2 ring-[rgb(var(--color-surface))]"><MemberAvatar avatar={m.avatar} name={m.displayName} size={28} /></span>
    ))}
    {people.length > SHOWN && (
      <span className="w-7 h-7 rounded-full ring-2 ring-[rgb(var(--color-surface))] bg-[rgb(var(--color-hover))] flex items-center justify-center text-caption font-semibold text-[rgb(var(--color-text-secondary))]">+{people.length - SHOWN}</span>
    )}
  </span>
);

export default TeamAvatars;
