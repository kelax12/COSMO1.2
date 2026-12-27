import { useEffect, useMemo, useState } from 'react';
import { readProfileAvatar } from '@/modules/user/profile.repository';
import type { User } from './AuthContext';

const isGooglePhoto = (url?: string | null): url is string => !!url && /^https:\/\/lh3\.googleusercontent\.com\//i.test(url);

/**
 * La photo importée dans COSMO, rendue à son propriétaire.
 *
 * Chaque connexion Google réécrit `user_metadata.avatar_url` : la personne
 * revoyait sa photo Google alors que les autres voient celle de `profiles`.
 * Seul ce cas est corrigé : une photo importée ou retirée à l'instant se lit
 * dans la session, le profil n'étant écrit qu'après.
 */
export function useOwnPhoto(user: User | null): User | null {
  const [imported, setImported] = useState<{ id: string; url: string } | null>(null);
  const id = user?.id;
  const overwritten = isGooglePhoto(user?.avatar);

  useEffect(() => {
    if (!id || !overwritten) return;
    let active = true;
    void readProfileAvatar(id).then((url) => {
      if (active) setImported(url && !isGooglePhoto(url) ? { id, url } : null);
    });
    return () => { active = false; };
  }, [id, overwritten]);

  return useMemo(
    () => (user && overwritten && imported?.id === user.id ? { ...user, avatar: imported.url } : user),
    [user, overwritten, imported],
  );
}

/** Le compte de la session, avec la photo de son profil. */
export function useAccount() {
  const [account, setAccount] = useState<User | null>(null);
  return [useOwnPhoto(account), setAccount] as const;
}
