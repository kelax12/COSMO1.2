// Durée estimée d'une tâche, sur grand écran.
import { AlertCircle, Plus, Minus } from 'lucide-react';
import { useT } from '@/i18n/useT';
import type { DesktopBodyProps } from './TaskModalDesktopBody';

const labelClass = 'block text-xs font-semibold uppercase tracking-wider mb-2';
const labelStyle = { color: 'rgb(var(--color-text-secondary))' };

/** Message d'erreur sous un champ. */
function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <div id={id} className="flex items-center gap-2 mt-1 text-red-600 dark:text-red-400 text-sm" role="alert">
      <AlertCircle size={14} aria-hidden="true" />
      {message}
    </div>
  );
}

/** Durée estimée en minutes, saisie ou ±5. */
export function DurationField({ formData, handleInputChange, errors, okrFields, setFormData, setErrors }: Pick<DesktopBodyProps, 'formData' | 'handleInputChange' | 'errors' | 'okrFields' | 'setFormData' | 'setErrors'>) {
  const { t } = useT('taskModal');
  const step = (next: (cur: number) => number) => {
    setFormData((prev) => {
      const cur = typeof prev.estimatedTime === 'number' ? prev.estimatedTime : 0;
      return { ...prev, estimatedTime: next(cur) };
    });
    if (errors.estimatedTime) setErrors((prev) => ({ ...prev, estimatedTime: '' }));
  };
  const stepClass = 'w-12 h-12 flex items-center justify-center border rounded-lg hover:border-[rgb(var(--color-border-strong))] transition-colors shrink-0';
  const stepStyle = { borderColor: 'rgb(var(--color-border))', color: 'rgb(var(--color-text-primary))', backgroundColor: 'rgb(var(--color-surface))' };
  return (
    <div>
      <label htmlFor="task-time" className={labelClass} style={labelStyle}>
        {t('fields.durationMin')} <span className="normal-case font-normal opacity-60">{t('common.optional')}</span>
      </label>
      <div className="flex items-stretch gap-2">
        <input
          id="task-time"
          type="number"
          value={formData.estimatedTime === 0 ? '' : formData.estimatedTime}
          onChange={(e) => handleInputChange('estimatedTime', e.target.value === '' ? '' : Number(e.target.value))}
          placeholder={t('desktop.minuteEstimate')}
          className={`flex-1 min-w-0 px-[0.875425rem] h-[2.626275rem] border rounded-lg focus:outline-none hover:border-[rgb(var(--color-border-strong))] focus:border-[rgb(var(--color-accent))] focus:ring-1 focus:ring-[rgb(var(--color-accent))] transition-all text-[0.875425rem] ${
            errors.estimatedTime ? 'border-[rgb(var(--color-error))]' : 'border-[rgb(var(--color-border))]'
          } ${okrFields.estimatedTime ? 'bg-blue-50/50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800' : ''}`}
          style={{
            backgroundColor: okrFields.estimatedTime ? undefined : 'rgb(var(--color-surface))',
            color: 'rgb(var(--color-text-primary))',
            borderColor: errors.estimatedTime ? 'rgb(var(--color-error))' : undefined,
          }}
          aria-describedby={errors.estimatedTime ? 'time-error' : undefined}
          aria-invalid={!!errors.estimatedTime}
        />
        <button type="button" onClick={() => step((cur) => Math.max(0, cur - 5))} className={stepClass} style={stepStyle} aria-label={t('fields.decrease5')}>
          <Minus size={18} />
        </button>
        <button type="button" onClick={() => step((cur) => cur + 5)} className={stepClass} style={stepStyle} aria-label={t('fields.increase5')}>
          <Plus size={18} />
        </button>
      </div>
      <FieldError id="time-error" message={errors.estimatedTime} />
    </div>
  );
}
