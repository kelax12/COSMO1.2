import React from 'react';
import { Plus } from 'lucide-react';
import { useT } from '@/i18n/useT';
import { haptic } from './mobile-motion';

/** Évènement écouté par `MobileTabBar`, qui monte la feuille de création. */
export const OPEN_MOBILE_CREATE = 'open-mobile-create';

/** « Créer », toujours en haut à droite : l'unique entrée de création sur téléphone. */
const CreateButton: React.FC = () => {
  const { t } = useT('common');
  return (
    <button
      type="button"
      aria-label={t('nav.create')}
      aria-haspopup="dialog"
      data-tutorial-id="create-tab"
      onClick={() => { haptic(8); window.dispatchEvent(new CustomEvent(OPEN_MOBILE_CREATE)); }}
      className="-mr-1 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
    >
      <span className="flex size-9 items-center justify-center rounded-full bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-background))]">
        <Plus size={22} strokeWidth={2.4} aria-hidden="true" />
      </span>
    </button>
  );
};

export default CreateButton;
