import React from 'react';
import { motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { OkrIcon } from '@/components/icons/cosmo-icons';
import { useT } from '@/i18n/useT';

/** Aucun objectif à montrer : rien de créé, ou rien qui passe les filtres. */
const OKREmptyState: React.FC<{ unfiltered: boolean; onCreate: () => void }> = ({ unfiltered, onCreate }) => {
  const { t } = useT('okr');
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex flex-col items-center justify-center py-20 px-6 text-center"
    >
      <div className="w-20 h-20 rounded-2xl bg-green-50 dark:bg-green-500/10 flex items-center justify-center mb-6 border border-green-100 dark:border-green-400/20">
        <OkrIcon className="w-10 h-10 text-green-500 dark:text-green-400" strokeWidth={1.75} />
      </div>
      <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">
        {unfiltered
          ? t('page.empty.allTitle')
          : t('page.empty.filteredTitle')}
      </h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6">
        {unfiltered
          ? t('page.empty.noneDescription')
          : t('page.empty.filteredDescription')}
      </p>
      <button
        onClick={onCreate}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-semibold transition-colors shadow-sm"
      >
        <Plus className="w-4 h-4" />
        {t('page.createOkr')}
      </button>
    </motion.div>
  );
};

export default OKREmptyState;
