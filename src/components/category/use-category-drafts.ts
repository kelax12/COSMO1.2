import { useEffect, useRef, useState } from 'react';
import type { Category } from '@/modules/categories';
import { mergeCategoryDrafts } from './merge-drafts';

/** Brouillon de l'arbre : une relecture du serveur s'y fond, elle ne le remplace pas. */
export function useCategoryDrafts(categories: Category[]) {
  const [drafts, setDrafts] = useState<Category[]>(categories);
  const syncedWith = useRef(categories);
  useEffect(() => {
    const before = syncedWith.current;
    syncedWith.current = categories;
    if (before !== categories) setDrafts((current) => mergeCategoryDrafts(before, categories, current));
  }, [categories]);
  return [drafts, setDrafts] as const;
}
