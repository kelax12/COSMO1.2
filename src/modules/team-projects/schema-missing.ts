// Une table ou une fonction qui n'existe pas encore (migration différée).
//
// Seuls ces quatre codes disent « pas encore installé » ; toute autre erreur
// remonte, une panne ne se déguise jamais en fonctionnalité absente.
const MISSING = new Set(['42P01', 'PGRST205', '42883', 'PGRST202']);

export const isMissingFromSchema = (error: { code?: string } | null | undefined): boolean =>
  !!error?.code && MISSING.has(error.code);
