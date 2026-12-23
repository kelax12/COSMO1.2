// La pop-up d'un choix trop grand pour la fiche (calendrier, liste de tâches) :
// elle s'empile dessus, et un clic dehors, Échap ou la croix y ramènent.
import { useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import { useT } from '@/i18n/useT';

interface TaskPopupProps {
  title: string;
  onClose: () => void;
  /** `fit` : la largeur du calendrier (celle de `DatePopup`) ; `list` : celle d'une liste. */
  size?: 'fit' | 'list';
  children: ReactNode;
}

/** Montée = ouverte. Rien à valider : chaque choix est déjà dans le brouillon de la fiche. */
const TaskPopup = ({ title, onClose, size = 'list', children }: TaskPopupProps) => {
  const { t } = useT('common');
  const titleId = useId();
  // C-53 : seule la surface du dessus réagit à Échap, et le focus revient au déclencheur.
  const { ref, dialogProps } = useModalA11y<HTMLDivElement>({ open: true, onClose, labelledBy: titleId });
  return createPortal(
    <div
      ref={ref}
      {...dialogProps}
      className="pointer-events-auto fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 p-4"
      // Un portail remonte ses évènements React : sans arrêt, la fiche les recevrait.
      onClick={(e) => { e.stopPropagation(); onClose(); }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[80dvh] max-w-full flex-col overflow-hidden rounded-2xl bg-[rgb(var(--color-surface))] shadow-2xl ${size === 'list' ? 'w-full sm:w-[26rem]' : 'w-full sm:w-[28rem]'}`}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 pl-5 pr-2 pt-2">
          <h2 id={titleId} className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('actions.close')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex min-h-0 flex-col overflow-y-auto px-3 pb-3">{children}</div>
      </div>
    </div>,
    document.body,
  );
};

export default TaskPopup;
