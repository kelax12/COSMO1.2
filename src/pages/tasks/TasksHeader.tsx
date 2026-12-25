import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarDays, Search } from 'lucide-react';
import { PageHeading } from '@/components/ui/typography';
import { MobileHeader, TouchTarget } from '@/components/mobile';
import MobileDisplaySheet from './MobileDisplaySheet';
import MobileSortButton from './MobileSortButton';
import { openTaskSearch } from './search-open.store';
import ColorSettingsModal from '@/components/ColorSettingsModal';
import { useT } from '@/i18n/useT';
import ViewModeToggle from '@/components/task-board/ViewModeToggle';

interface TasksHeaderProps {
  showDeadlineCalendar: boolean;
  onToggleCalendar: () => void;
  sort: React.ComponentProps<typeof MobileSortButton>;
}

/**
 * En-tête de la page Tâches.
 *
 * Deux rendus distincts et assumés :
 * - mobile → `MobileHeader` (grand titre qui se compacte au scroll), partagé
 *   par toutes les pages mobile
 * - desktop (`hidden md:flex`) → le rendu historique, inchangé
 *
 * Les faire diverger explicitement vaut mieux qu'un compromis responsive qui
 * ne satisfait ni l'un ni l'autre — c'est ce compromis qui donnait au mobile
 * son allure de « desktop rétréci ».
 *
 * `data-tutorial-id="tasks-calendar-toggle"` ne vit plus que sur desktop ;
 * le tutoriel mobile vise `tasks-display` (feuille « Affichage », maquette 140).
 */
const TasksHeader: React.FC<TasksHeaderProps> = ({
  showDeadlineCalendar,
  onToggleCalendar,
  sort,
}) => {
  const { t } = useT('tasks');
  // Reglages de couleurs des categories. L'engrenage vivait dans le coin de la
  // carte « Taches en cours », masquee sur mobile : sans
  // ce report, la seule porte vers ces reglages disparaissait avec elle.
  const [showColorSettings, setShowColorSettings] = useState(false);


  return (
    <>
      {/* ── Mobile ── */}
      <MobileHeader
        title={t('header.title')}
        actions={
          <>
            <TouchTarget
              aria-label={t('search.open')}
              aria-haspopup="dialog"
              onClick={openTaskSearch}
              data-tutorial-id="tasks-search"
              className="text-[rgb(var(--color-text-primary))]"
            >
              <Search size={22} aria-hidden="true" />
            </TouchTarget>
            <MobileSortButton {...sort} />
            <MobileDisplaySheet
              showDeadlineCalendar={showDeadlineCalendar}
              onToggleCalendar={onToggleCalendar}
              onOpenColorSettings={() => setShowColorSettings(true)}
            />
          </>
        }
      />

      <ColorSettingsModal
        isOpen={showColorSettings}
        onClose={() => setShowColorSettings(false)}
      />

      {/* ── Desktop (inchangé) ── */}
      <motion.header
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.1 }}
        className="hidden md:flex flex-col gap-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex-1 min-w-0">
            <PageHeading as="h1" variant="compact">
              {t('header.title')}
            </PageHeading>
          </div>

          <motion.div
            initial={{ x: 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="flex items-center gap-2 shrink-0"
          >
            <ViewModeToggle />
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onToggleCalendar}
              data-tutorial-id="tasks-calendar-toggle"
              data-guide-id="perso-tasks-calendar"
              aria-label={showDeadlineCalendar ? t('header.hideCalendar') : t('header.showCalendar')}
              className={`flex items-center justify-center gap-2 rounded-lg min-w-11 min-h-11 px-3 sm:px-4 py-2 transition-all shadow-sm border font-medium text-sm ${
                showDeadlineCalendar
                  ? 'bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] border-[rgb(var(--color-accent-solid))] dark:bg-[rgb(var(--color-accent-solid))] dark:border-[rgb(var(--color-accent-solid))] shadow-md'
                  : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text-secondary))] border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-hover))] hover:border-[rgb(var(--color-border-strong))]'
              }`}
            >
              <CalendarDays
                size={18}
                className={
                  showDeadlineCalendar
                    ? 'text-white'
                    : 'text-blue-600'
                }
              />
              <span className="hidden sm:inline">{t('header.calendar')}</span>
            </motion.button>
          </motion.div>
        </div>
      </motion.header>
    </>
  );
};

export default TasksHeader;
