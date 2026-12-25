import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownWideNarrow, ArrowDown, ArrowUp, Check } from 'lucide-react';
import { BottomSheet, TouchTarget } from '@/components/mobile';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';

/**
 * Le tri de la page Tâches, sur mobile : une icône de l'en-tête. Son libellé
 * accessible dit le critère courant, la feuille le coche.
 *
 * Desktop : `TaskFilter` garde son `<select>`, ce composant est `md:hidden`.
 */

interface Props {
  /** Critère courant : 'priority' | 'deadline' | 'createdAt' | 'name' | 'category'. */
  field: string;
  direction: 'asc' | 'desc';
  onFieldChange: (value: string) => void;
  onToggleDirection: () => void;
}

/** Les cinq critères, avec leur libellé long (feuille) et court (pilule). */
const FIELDS: Array<{ value: string; longKey: KeyOf<'tasks'>; shortKey: KeyOf<'tasks'> }> = [
  { value: 'priority', longKey: 'sort.priority', shortKey: 'sort.shortPriority' },
  { value: 'deadline', longKey: 'sort.deadline', shortKey: 'sort.shortDeadline' },
  { value: 'createdAt', longKey: 'sort.createdAt', shortKey: 'sort.shortCreatedAt' },
  { value: 'name', longKey: 'sort.name', shortKey: 'sort.shortName' },
  { value: 'category', longKey: 'sort.category', shortKey: 'sort.shortCategory' },
];

const MobileSortButton: React.FC<Props> = ({ field, direction, onFieldChange, onToggleDirection }) => {
  const { t } = useT('tasks');
  const [open, setOpen] = useState(false);
  const current = FIELDS.find((f) => f.value === field);

  return (
    <>
      <TouchTarget
        onClick={() => setOpen(true)}
        aria-label={`${t('sort.label')} : ${current ? t(current.shortKey) : t('sort.label')}`}
        aria-haspopup="dialog"
        className="text-[rgb(var(--color-text-primary))]"
      >
        <ArrowDownWideNarrow size={22} aria-hidden="true" />
      </TouchTarget>

      {/* Portail : l'en-tête est `sticky z-30`, un contexte d'empilement sous la barre du bas. */}
      {createPortal(
      <BottomSheet open={open} onClose={() => setOpen(false)} ariaLabel={t('sort.label')}>
        <div className="px-gutter pb-4">
          <h2 className="text-title font-bold py-3 text-[rgb(var(--color-text-primary))]">
            {t('sort.label')}
          </h2>

          <ul>
            {FIELDS.map((f, index) => (
              <li key={f.value}>
                <button
                  type="button"
                  onClick={() => onFieldChange(f.value)}
                  aria-pressed={f.value === field}
                  className="flex w-full items-center gap-3 text-left active:bg-[rgb(var(--color-hover))]"
                >
                  <span
                    className={`flex flex-1 items-center gap-3 min-h-touch py-3 ${
                      index < FIELDS.length - 1 ? 'border-b border-[rgb(var(--color-border))]' : ''
                    }`}
                  >
                    <span className="flex-1 text-body text-[rgb(var(--color-text-primary))]">
                      {t(f.longKey)}
                    </span>
                    {f.value === field && (
                      <Check size={18} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent))]" />
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {/* ⚠️ Ni le critère ni le sens ne referment la feuille : trier est un
              choix EN DEUX TEMPS, et changer de critère remet le sens en
              croissant (`handleFilterChange`). Refermer au premier appui
              obligerait à rouvrir pour la moitié du réglage. */}
          <button
            type="button"
            onClick={onToggleDirection}
            className="mt-4 flex w-full items-center gap-3 min-h-touch px-4 rounded-xl bg-[rgb(var(--color-chip-bg))] text-[rgb(var(--color-text-primary))] active:bg-[rgb(var(--color-hover))]"
          >
            {direction === 'asc'
              ? <ArrowUp size={18} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent))]" />
              : <ArrowDown size={18} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent))]" />}
            <span className="flex-1 text-left text-body">
              {direction === 'asc' ? t('sort.ascTitle') : t('sort.descTitle')}
            </span>
          </button>
        </div>
      </BottomSheet>,
      document.body,
      )}
    </>
  );
};

export default MobileSortButton;
