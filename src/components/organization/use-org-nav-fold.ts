import { useCallback, useEffect, useState } from 'react';
import { readJson, safeSetItem } from '@/lib/safe-json';
import { useBracketShortcut } from '@/components/layout/use-bracket-shortcut';

const KEY = 'cosmo_org_nav_folded';

/** Barre repliée ? Préférence d'affichage, par appareil. Illisible = dépliée. */
export const readOrgNavFolded = (): boolean => readJson<unknown>(KEY) === true;

/** Largeurs de la barre : 232 px, 64 px repliée. Partagées avec l'attente (`Layout`). */
export const orgNavWidth = (folded: boolean): string => (folded ? 'w-16' : 'w-[232px]');

/** État replié, mémorisé, et son raccourci « [ » (celui de la barre perso). */
export function useOrgNavFold(): [boolean, () => void] {
  const [folded, setFolded] = useState(readOrgNavFolded);
  useEffect(() => { safeSetItem(KEY, JSON.stringify(folded)); }, [folded]);
  const toggle = useCallback(() => setFolded((prev) => !prev), []);
  useBracketShortcut(toggle);
  return [folded, toggle];
}
