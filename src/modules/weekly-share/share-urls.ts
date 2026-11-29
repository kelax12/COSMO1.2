// Liens de partage vers les réseaux. Instagram n'a pas d'URL de partage web :
// on passe par le partage natif (fichier PNG) ou le téléchargement de l'image.

export const PUBLIC_SITE_ORIGIN = 'https://thecosmo.app';

export function buildPublicShareUrl(origin: string, token: string, localePrefix = ''): string {
  return `${origin}${localePrefix}/hebdo/${token}`;
}

export function xShareUrl(url: string, text: string): string {
  return `https://twitter.com/intent/tweet?${new URLSearchParams({ text, url })}`;
}

export function linkedInShareUrl(url: string): string {
  return `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url })}`;
}

/** Lien « Fait avec Cosmo » de la page publique (le backlink). */
export function madeWithCosmoUrl(): string {
  return `${PUBLIC_SITE_ORIGIN}/?${new URLSearchParams({ utm_source: 'hebdo', utm_medium: 'partage' })}`;
}
