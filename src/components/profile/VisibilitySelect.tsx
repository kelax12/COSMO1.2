// ═══════════════════════════════════════════════════════════════════
// Sélecteur Privé / Amis / Public (mig. 269, maquettes 390, 405, 407).
// `inheritLabel` ajoute l'option « Comme la catégorie » (valeur `null`) :
// OKR, tâche, catégorie ; jamais une habitude.
// ═══════════════════════════════════════════════════════════════════
import React from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useT } from '@/i18n/useT';
import { VISIBILITY_LEVELS, type Visibility } from '@/lib/visibility';

const INHERIT = 'inherit';

interface VisibilitySelectProps {
  value: Visibility | null;
  onChange: (value: Visibility | null) => void;
  /** Libellé de l'option `null` ; absent = pas d'héritage possible. */
  inheritLabel?: string;
  /** Nom accessible : l'élément réglé (« Visibilité de Lecture »). */
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}

const VisibilitySelect: React.FC<VisibilitySelectProps> = ({ value, onChange, inheritLabel, ariaLabel, disabled, className }) => {
  const { t: tc } = useT('common');
  return (
    <Select
      value={value ?? INHERIT}
      onValueChange={(v) => onChange(v === INHERIT ? null : (v as Visibility))}
      disabled={disabled}
    >
      <SelectTrigger aria-label={ariaLabel} className={`h-8 w-[9.5rem] text-xs ${className ?? ''}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {inheritLabel && <SelectItem value={INHERIT}>{inheritLabel}</SelectItem>}
        {VISIBILITY_LEVELS.map((level) => (
          <SelectItem key={level} value={level}>{tc(`visibility.${level}`)}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

export default VisibilitySelect;
