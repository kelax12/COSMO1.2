import type React from 'react';

/** Deux initiales au plus, prises sur les deux premiers mots du nom. */
const orgInitials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');

/**
 * Pastille de l'organisation : son logo, sinon ses initiales. Peintes en CSS : dans le DOM, axe
 * les compte comme texte du bouton (« NS Nova Studio »), absent de son nom accessible.
 */
export const OrgMark: React.FC<{ name: string; avatarUrl?: string | null }> = ({ name, avatarUrl }) => (
  <span
    aria-hidden="true"
    data-initials={avatarUrl ? undefined : orgInitials(name)}
    className="before:content-[attr(data-initials)] w-5 h-5 rounded-[5px] shrink-0 overflow-hidden inline-flex items-center justify-center bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-surface))] text-[10px] font-semibold leading-none"
  >
    {avatarUrl && <img src={avatarUrl} alt="" className="w-full h-full object-cover" />}
  </span>
);
