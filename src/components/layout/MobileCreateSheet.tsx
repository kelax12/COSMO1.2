import React, { Suspense, useState } from 'react';
import { useNavigate } from 'react-router';
import { Calendar, CheckSquare, ChevronRight, Repeat, Target, type LucideIcon } from 'lucide-react';
import BottomSheet from '@/components/mobile/BottomSheet';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useMountedAfterFirstOpen } from '@/lib/hooks/use-mounted-after-first-open';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';

// La fiche de tâche ne pèse que si l'on crée depuis cet onglet.
const TaskModal = lazyWithRetry(() => import('@/components/TaskModal'), ['org', 'overlays', 'taskModal', 'tasks']);

interface Props {
  open: boolean;
  onClose: () => void;
}

interface CreateRow {
  labelKey: KeyOf<'common'>;
  icon: LucideIcon;
  /** Page qui porte le formulaire ; absente pour une tâche, dont la fiche s'ouvre sur place. */
  to?: string;
  /** Évènement que cette page écoute quand on y est déjà. */
  event?: string;
}

const ROWS: CreateRow[] = [
  { labelKey: 'nav.createSheet.task', icon: CheckSquare },
  { labelKey: 'nav.createSheet.event', icon: Calendar, to: '/agenda', event: 'open-agenda-create' },
  { labelKey: 'nav.createSheet.habit', icon: Repeat, to: '/habits' },
  { labelKey: 'nav.createSheet.objective', icon: Target, to: '/okr' },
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

  const pick = (row: CreateRow) => {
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
      <ul className="px-5 pb-4 pt-1" data-mobile-create-sheet>
        {ROWS.map((row) => {
          const Icon = row.icon;
          return (
            <li key={row.labelKey} className="border-t border-[rgb(var(--color-border-muted))] first:border-t-0">
              <button type="button" onClick={() => pick(row)} className="flex w-full items-center gap-3.5 min-h-[56px] text-left">
                <Icon size={24} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-primary))]" />
                <span className="flex-1 text-headline font-medium text-[rgb(var(--color-text-primary))]">{t(row.labelKey)}</span>
                <ChevronRight size={20} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
              </button>
            </li>
          );
        })}
      </ul>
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
