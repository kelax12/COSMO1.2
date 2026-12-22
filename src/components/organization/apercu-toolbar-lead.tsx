import { createContext, useContext, type ReactNode } from 'react';

/**
 * Ce que la page pose dans la barre de l'Aperçu, à gauche de « Modifier », sans
 * ajouter de ligne (lien vidéo de la démo). Vide ailleurs : dashboard perso.
 */
export const ApercuToolbarLead = createContext<ReactNode>(null);

/** La barre des widgets. En édition, ses boutons prennent toute la place. */
export function ToolbarRow({ editing, children }: { editing: boolean; children: ReactNode }) {
  const lead = useContext(ApercuToolbarLead);
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 min-h-touch">
      {!editing && lead}
      {children}
    </div>
  );
}
