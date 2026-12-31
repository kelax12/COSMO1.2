// Le haut de la fiche : rond pour terminer, titre en grand, description.
import { useLayoutEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import DescriptionField from '@/components/DescriptionField';
import { useT } from '@/i18n/useT';

interface TeamTaskTitleProps {
  name: string;
  onNameChange: (name: string) => void;
  /** Absent en création : rien à terminer. */
  completion?: { done: boolean; onToggle: () => void };
  readOnly: boolean;
  autoFocus: boolean;
  onSubmit: () => void;
}

export const TeamTaskTitle = ({ name, onNameChange, completion, readOnly, autoFocus, onSubmit }: TeamTaskTitleProps) => {
  const { t } = useT('org');
  const ref = useRef<HTMLTextAreaElement>(null);
  // Un titre long passe à la ligne au lieu de se couper : hauteur = contenu.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [name]);

  return (
    <div data-guide-id="task-form-title" className="flex items-start gap-1">
      {completion && (
        <button
          type="button"
          aria-pressed={completion.done}
          aria-label={t(completion.done ? 'projects.markIncomplete' : 'projects.markComplete')}
          disabled={readOnly}
          onClick={completion.onToggle}
          className="-ml-2.5 flex md:-mt-1.5 h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[rgb(var(--color-hover))] disabled:cursor-default disabled:hover:bg-transparent"
        >
          <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${completion.done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-[rgb(var(--color-text-muted))]'}`}>
            {completion.done && <Check size={14} strokeWidth={3} aria-hidden="true" />}
          </span>
        </button>
      )}
      {readOnly ? (
        <h2 className="m-sheet-title min-w-0 flex-1 break-words py-1.5 md:py-0 text-title font-bold leading-8 tracking-tight text-[rgb(var(--color-text-primary))]">{name}</h2>
      ) : (
        <>
          <label htmlFor="team-task-name" className="sr-only">{t('taskModal.name')}</label>
          <textarea
            ref={ref}
            id="team-task-name"
            rows={1}
            value={name}
            // Un titre tient sur une ligne : un retour collé devient une espace.
            onChange={(e) => onNameChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              onSubmit();
            }}
            placeholder={t('taskModal.namePlaceholder')}
            autoFocus={autoFocus}
            maxLength={500}
            className="m-sheet-title no-input-chrome min-w-0 flex-1 resize-none overflow-hidden bg-transparent px-0 py-1.5 md:py-0 text-title font-bold leading-8 tracking-tight text-[rgb(var(--color-text-primary))] placeholder:text-[rgb(var(--color-text-muted))] focus:outline-none"
          />
        </>
      )}
    </div>
  );
};

export const TeamTaskDescription = ({ value, onChange, readOnly }: { value: string; onChange: (v: string) => void; readOnly: boolean }) => {
  const { t } = useT('org');
  if (readOnly) {
    return value ? <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[rgb(var(--color-text-secondary))]">{value}</p> : null;
  }
  return (
    <div>
      <label htmlFor="team-task-desc" className="sr-only">{t('taskModal.description')}</label>
      <DescriptionField
        id="team-task-desc"
        value={value}
        onChange={onChange}
        autoGrow
        placeholder={t('teamPage.addDescription')}
        expandedTitle={t('taskModal.description')}
        className="no-input-chrome w-full resize-none bg-transparent px-0 py-2.5 md:py-0 text-sm leading-relaxed text-[rgb(var(--color-text-primary))] placeholder:text-[rgb(var(--color-text-muted))] focus:outline-none"
      />
    </div>
  );
};
