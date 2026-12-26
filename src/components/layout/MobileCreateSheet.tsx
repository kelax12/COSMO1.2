import React, { Suspense, useState } from 'react';
import { useNavigate } from 'react-router';
import { Calendar, CheckSquare, type LucideIcon } from 'lucide-react';
import { HabitIcon, OkrIcon } from '@/components/icons/cosmo-icons';
import BottomSheet from '@/components/mobile/BottomSheet';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useMountedAfterFirstOpen } from '@/lib/hooks/use-mounted-after-first-open';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';
import './mobile-create-sheet.css';

// La fiche de tâche ne pèse que si l'on crée depuis cet onglet.
const TaskModal = lazyWithRetry(() => import('@/components/TaskModal'), ['org', 'overlays', 'taskModal', 'tasks']);

interface Props {
  open: boolean;
  onClose: () => void;
}

interface CreateRow {
  labelKey: KeyOf<'common'>;
  icon: LucideIcon;
  /** Teinte du module, celle de la page d'accueil publique : fond de la case, puis icône. */
  tile: string;
  tint: string;
  /** Page qui porte le formulaire ; absente pour une tâche, dont la fiche s'ouvre sur place. */
  to?: string;
  /** Évènement que cette page écoute quand on y est déjà. */
  event?: string;
}

const ROWS: CreateRow[] = [
  { labelKey: 'nav.createSheet.task', icon: CheckSquare, tile: 'bg-blue-500/10 dark:bg-blue-500/20', tint: 'text-blue-600 dark:text-blue-400' },
  { labelKey: 'nav.createSheet.event', icon: Calendar, tile: 'bg-red-500/10 dark:bg-red-500/20', tint: 'text-red-600 dark:text-red-400', to: '/agenda', event: 'open-agenda-create' },
  { labelKey: 'nav.createSheet.habit', icon: HabitIcon, tile: 'bg-yellow-500/15 dark:bg-yellow-500/20', tint: 'text-yellow-700 dark:text-yellow-400', to: '/habits' },
  { labelKey: 'nav.createSheet.objective', icon: OkrIcon, tile: 'bg-green-500/10 dark:bg-green-500/20', tint: 'text-green-700 dark:text-green-400', to: '/okr' },
];

/**
 * Feuille de l'onglet « Créer » : l'unique entrée de création sur mobile, elle
 * remplace les boutons flottants de chaque page. La fiche « Nouvelle tâche » s'ouvre
 * sur place, quelle que soit la page ; les autres ouvrent le formulaire de leur page.
 */
const MobileCreateSheet: React.FC<Props> = ({ open, onClose }) => {
  const { t } = useT('common');
  const navigate = useNavigate();
  const [taskOpen, setTaskOpen] = useState(false);
  const taskMounted = useMountedAfterFirstOpen(taskOpen);

  const pick = (row: Pick<CreateRow, 'to' | 'event'>) => {
    onClose();
    if (!row.to) { setTaskOpen(true); return; }
    // L'URL, pas `useLocation` : pendant le chargement d'une page, React Router garde l'ancienne.
    const here = window.location.pathname === row.to;
    // La page répond par `preventDefault` ; encore en chargement, elle lira `openCreate` en arrivant.
    if (here && row.event && !window.dispatchEvent(new CustomEvent(row.event, { cancelable: true }))) return;
    navigate(row.to, { state: { openCreate: true }, replace: here });
  };

  return (
    <>
    <BottomSheet open={open} onClose={onClose} ariaLabel={t('nav.createSheet.title')}>
      <div className="px-5 pb-5 pt-1" data-mobile-create-sheet>
        <h2 className="pb-3 text-title font-bold text-[rgb(var(--color-text-primary))]">{t('nav.createSheet.title')}</h2>
        <ul className="grid grid-cols-2 gap-2.5">
          {ROWS.map(({ icon: Icon, ...row }) => (
            <li key={row.labelKey}>
              <button
                type="button"
                onClick={() => pick(row)}
                className={`flex min-h-[104px] w-full flex-col items-start justify-between rounded-2xl p-4 text-left transition-transform active:scale-[0.97] ${row.tile}`}
              >
                <Icon size={26} strokeWidth={1.9} aria-hidden="true" className={row.tint} />
                <span className="text-headline font-semibold text-[rgb(var(--color-text-primary))]">{t(row.labelKey)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </BottomSheet>
    {taskMounted && (
      <Suspense fallback={null}>
        <TaskModal isOpen={taskOpen} onClose={() => setTaskOpen(false)} isCreating />
      </Suspense>
    )}
    </>
  );
};

export default MobileCreateSheet;
