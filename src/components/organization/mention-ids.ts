// Qui un texte mentionne : « @Nom », le nom le plus LONG d'abord. Sans cette règle,
// « @Marie Dupont » prévenait aussi une collègue qui s'affiche « Marie ».

interface Person {
  userId: string;
  displayName: string;
}

const continuesWord = (char: string | undefined) => !!char && /[\p{L}\p{N}]/u.test(char);

/** Ids mentionnés, dans l'ordre de l'annuaire. Deux homonymes sont tous les deux prévenus. */
export function mentionedUserIds(text: string, people: readonly Person[]): string[] {
  const names = new Set<string>();
  for (let at = text.indexOf('@'); at !== -1; at = text.indexOf('@', at + 1)) {
    const rest = text.slice(at + 1);
    const found = people
      .map((p) => p.displayName)
      .filter((name) => name && rest.startsWith(name) && !continuesWord(rest[name.length]))
      .sort((a, b) => b.length - a.length)[0];
    if (found) names.add(found);
  }
  return people.filter((p) => names.has(p.displayName)).map((p) => p.userId);
}
