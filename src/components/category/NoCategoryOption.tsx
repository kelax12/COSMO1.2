// Option « Sans catégorie » en tête de chaque sélecteur de catégorie
// (demande). Valeur portée : chaîne vide côté perso, `null` côté
// entreprise — c'est l'appelant qui choisit, ce composant ne fait que l'afficher.
import React from 'react';
import { Ban } from 'lucide-react';
import { useT } from '@/i18n/useT';

interface NoCategoryOptionProps {
  selected: boolean;
  onSelect: () => void;
}

const NoCategoryOption: React.FC<NoCategoryOptionProps> = ({ selected, onSelect }) => {
  const { t } = useT('common');
  const label = t('noCategory');
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onSelect}
      // 20 % plus petite que les catégories : 35 px de haut, texte 11 px.
      className="flex w-full items-center gap-1.5 min-h-[35px] ps-[2.25rem] text-left text-[11px] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]"
    >
      <Ban size={10} className="shrink-0 text-[rgb(var(--color-text-muted))]" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </button>
  );
};

export default NoCategoryOption;
