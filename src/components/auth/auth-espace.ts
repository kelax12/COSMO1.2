import { useSearchParams } from 'react-router';

/** Espace d'où l'on arrive : il décide seul de la palette (perso clair, entreprise sombre). */
export type AuthEspace = 'perso' | 'entreprise';

export const AUTH_ESPACE_PARAM = 'espace';

/** Lit `?espace=entreprise` ; toute autre valeur, ou son absence, vaut `perso`. */
export function parseAuthEspace(value: string | null): AuthEspace {
  return value === 'entreprise' ? 'entreprise' : 'perso';
}

export function useAuthEspace(): AuthEspace {
  const [searchParams] = useSearchParams();
  return parseAuthEspace(searchParams.get(AUTH_ESPACE_PARAM));
}

/** Classe qui fige la palette, indépendante du thème posé sur <html>. */
export function authScopeClass(espace: AuthEspace): string {
  return `auth-scope auth-scope--${espace}`;
}
