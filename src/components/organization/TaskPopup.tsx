// La pop-up d'un choix trop grand pour la fiche (calendrier, liste de tâches) :
// elle s'empile dessus, et un clic dehors, Échap ou la croix y ramènent.
// Radix et non un portail maison : ouverte depuis une fenêtre Radix (tâche
// perso, objectifs), celle-ci reprenait le focus et le calendrier était
// inatteignable au clavier. `DialogContent` s'empile aussi sur les fiches maison.
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useT } from '@/i18n/useT';

const WIDTH = { list: 'sm:max-w-[26rem]', fit: 'sm:max-w-[30.8rem]', wide: 'sm:max-w-[42rem]' } as const;

interface TaskPopupProps {
  title: string;
  onClose: () => void;
  /** `fit` : la largeur du calendrier (celle de `DatePopup`) ; `list` : celle d'une liste ; `wide` : deux colonnes. */
  size?: keyof typeof WIDTH;
  children: ReactNode;
}

/** Montée = ouverte. Rien à valider : chaque choix est déjà dans le brouillon de la fiche. */
const TaskPopup = ({ title, onClose, size = 'list', children }: TaskPopupProps) => {
  const { t } = useT('common');
  return (
    <Dialog open onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        overlayClassName="z-[10000] bg-black/40 backdrop-blur-none !animate-none"
        className={`z-[10000] flex max-h-[80dvh] w-[calc(100vw-2rem)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-[rgb(var(--color-surface))] p-0 shadow-2xl !animate-none ${WIDTH[size]}`}
        // Un portail remonte ses évènements React : sans arrêt, la fiche les recevrait.
        onClick={(e) => e.stopPropagation()}
        // Comme `DatePopup` : le jour choisi, où les flèches agissent, pas la croix.
        onOpenAutoFocus={(e) => {
          const day = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>('[data-slot="calendar"] button[tabindex="0"]');
          if (!day) return;
          e.preventDefault();
          day.focus();
        }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 pl-5 pr-2 pt-2">
          <DialogTitle className="text-sm font-semibold leading-5 text-[rgb(var(--color-text-primary))]">{title}</DialogTitle>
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
      </DialogContent>
    </Dialog>
  );
};

export default TaskPopup;
