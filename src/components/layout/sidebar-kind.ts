/** Quelle barre latérale : aucune sur mobile, celle de l'entreprise pour un membre sur `/entreprise/*`, sinon la perso. */
export const sidebarKind = (isMobile: boolean, isOrgMember: boolean, pathname: string): 'none' | 'org' | 'perso' => {
  if (isMobile) return 'none';
  return isOrgMember && /^\/entreprise(\/|$)/.test(pathname) ? 'org' : 'perso';
};
