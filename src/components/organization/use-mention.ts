import { useMemo, useRef, useState } from 'react';
import type { OrgMember } from '@/modules/organizations';

/**
 * Mention en cours de frappe : « @ » suivi de texte sans espace, en fin de
 * saisie uniquement. Partagé par le fil d'une tâche et par le premier
 * commentaire d'une tâche en création ; les ids sont recalculés du texte à
 * l'envoi (`mentionedUserIds`), jamais gardés ici.
 */
export function useMention({ value, onChange, members, currentUserId }: {
  value: string;
  onChange: (value: string) => void;
  members: OrgMember[];
  currentUserId?: string;
}) {
  const [query, setQuery] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const candidates = useMemo(() => {
    if (query === null) return [];
    return members
      .filter((m) => m.userId !== currentUserId)
      .filter((m) => m.displayName.toLowerCase().includes(query))
      .slice(0, 5);
  }, [members, query, currentUserId]);

  return {
    inputRef,
    candidates,
    change: (next: string) => {
      onChange(next);
      const match = /(?:^|\s)@([^\s@]*)$/.exec(next);
      setQuery(match ? match[1].toLowerCase() : null);
    },
    pick: (m: OrgMember) => {
      onChange(value.replace(/@[^\s@]*$/, `@${m.displayName} `));
      setQuery(null);
      inputRef.current?.focus();
    },
    reset: () => setQuery(null),
  };
}
