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
  /** Le module créé : la case prend sa couleur (`.m-tile`, index.css). */
  module: 'tasks' | 'agenda' | 'habits' | 'okr';
  /** Page qui porte le formulaire ; absente pour une tâche, dont la fiche s'ouvre sur place. */
  to?: string;
  /** Évènement que cette page écoute quand on y est déjà. */
  event?: string;
}

const ROWS: CreateRow[] = [
  { labelKey: 'nav.createSheet.task', icon: CheckSquare, module: 'tasks' },
  { labelKey: 'nav.createSheet.event', icon: Calendar, module: 'agenda', to: '/agenda', event: 'open-agenda-create' },
  { labelKey: 'nav.createSheet.habit', icon: HabitIcon, module: 'habits', to: '/habits' },
  { labelKey: 'nav.createSheet.objective', icon: OkrIcon, module: 'okr', to: '/okr' },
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
        <h2 className="m-headline-sm pb-3 text-[rgb(var(--color-text-primary))]">{t('nav.createSheet.title')}</h2>
        <ul className="grid grid-cols-2 gap-2.5">
          {ROWS.map(({ icon: Icon, ...row }) => (
            <li key={row.labelKey}>
              <button
                type="button"
                onClick={() => pick(row)}
                data-module={row.module}
                className="m-tile flex min-h-[124px] w-full flex-col items-start justify-between rounded-[24px] p-4 text-left transition-transform active:scale-[0.97]"
              >
                <Icon size={30} strokeWidth={2.1} aria-hidden="true" />
                <span className="font-hero text-title font-bold tracking-[-0.03em]">{t(row.labelKey)}</span>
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
