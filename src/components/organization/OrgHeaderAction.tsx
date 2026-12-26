import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, type LucideIcon } from 'lucide-react';
import TouchTarget from '@/components/mobile/TouchTarget';

/** Emplacement que l'en-tête mobile réserve à l'action de la section ouverte. */
export const ORG_HEADER_SLOT = 'org-header-action';

interface Props {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  icon?: LucideIcon;
  guideId?: string;
}

/**
 * MOBILE : l'action de création d'une section, icône nue dans l'en-tête de la
 * page. ❌ Ni bouton flottant ni bloc bleu : l'onglet « Créer » est le seul de l'app.
 */
const OrgHeaderAction = ({ label, onClick, disabled, icon: Icon = Plus, guideId }: Props) => {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setSlot(document.getElementById(ORG_HEADER_SLOT)), []);
  const button = (
    <TouchTarget
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      data-guide-id={guideId}
      className="-mr-2.5 text-[rgb(var(--color-text-primary))] md:hidden"
    >
      <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
    </TouchTarget>
  );
  return slot ? createPortal(button, slot) : button;
};

export default OrgHeaderAction;
