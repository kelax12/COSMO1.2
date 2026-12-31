import React from 'react';
import { ChevronRight } from 'lucide-react';
import { useT } from '@/i18n/useT';

/** Bascule entre la vue d'ensemble et le graphique détaillé. */
const DetailToggle: React.FC<{ open: boolean; onToggle: () => void }> = ({ open, onToggle }) => {
  const { t } = useT('statistics');
  return (
    <div className="flex items-center justify-end gap-3 mb-1 md:mb-0">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={open}
        className="inline-flex items-center gap-1 min-h-touch md:min-h-0 px-1 text-sm font-medium underline-offset-4 hover:underline transition-colors shrink-0"
        style={{ color: 'rgb(var(--color-accent))' }}
      >
        {open ? t('overview.showAll') : t('page.seeDetail')}
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    </div>
  );
};

export default DetailToggle;
