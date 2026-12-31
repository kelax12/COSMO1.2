import React from 'react';
import { ArrowUp, Trash2 } from 'lucide-react';
import { TouchTarget } from '@/components/mobile';
import { Input } from '@/components/ui/input';
import { useT } from '@/i18n/useT';

interface Values { title: string; targetValue: number; unit: string }

interface Props {
  kr: Values;
  onChange: (patch: Partial<Values>) => void;
  /** Absents : premier de la liste, ou seul. */
  onMoveUp?: () => void;
  onRemove?: () => void;
}

// Trois champs, une seule forme : blanche et cernée sur le bloc gris. L'unité
// était un texte nu après la cible, rien ne disait qu'elle se saisit (retour d'Axel).
const FIELD = 'h-12 min-w-0 rounded-[14px] px-3.5 text-body font-medium !border-[1.5px] !border-[rgb(var(--color-text-muted)/0.45)] !bg-[rgb(var(--color-background))] placeholder:font-normal';

const Field: React.FC<{ label: string; className?: string; children: React.ReactNode }> = ({ label, className = '', children }) => (
  <label className={`grid min-w-0 gap-1.5 ${className}`}>
    <span className="text-label font-medium text-[rgb(var(--color-text-secondary))]">{label}</span>
    {children}
  </label>
);

/** Sous-objectif sur téléphone : son nom sur toute la largeur, puis cible et unité côte à côte. */
const OKRKrMobileFields: React.FC<Props> = ({ kr, onChange, onMoveUp, onRemove }) => {
  const { t } = useT('okr');
  const { t: tCommon } = useT('common');
  return (
    <div className="grid gap-3 sm:hidden">
      <div className="flex items-end gap-1">
        <Field label={t('modal.keyResultName')} className="flex-1">
          <Input value={kr.title} placeholder={t('modal.keyResultPlaceholder')} onChange={(e) => onChange({ title: e.target.value })} className={FIELD} />
        </Field>
        {onMoveUp && <TouchTarget aria-label={t('modal.moveUp')} onClick={onMoveUp}><ArrowUp size={20} aria-hidden="true" /></TouchTarget>}
        {onRemove && <TouchTarget aria-label={tCommon('actions.remove')} onClick={onRemove} className="-mr-1.5"><Trash2 size={20} aria-hidden="true" /></TouchTarget>}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Field label={t('modal.target')}>
          <Input type="number" inputMode="decimal" value={kr.targetValue} onChange={(e) => onChange({ targetValue: Number(e.target.value) })} className={FIELD} />
        </Field>
        <Field label={t('modal.unit')}>
          <Input value={kr.unit} placeholder={t('modal.unitPlaceholder')} autoCapitalize="none" onChange={(e) => onChange({ unit: e.target.value })} className={FIELD} />
        </Field>
      </div>
    </div>
  );
};

export default OKRKrMobileFields;
