import React from 'react';
import { formatLate, isTaskOverdue } from '@/components/task-table/helpers';
import { useT } from '@/i18n/useT';

interface Props {
  value: string;
  onChange: (value: string) => void;
  inputRef: React.Ref<HTMLTextAreaElement>;
  /** Conteneur à secouer quand le nom manque (`useInvalidShake`). */
  boxRef: React.Ref<HTMLDivElement>;
  shaking: boolean;
  invalid: boolean;
  isCreating: boolean;
  /** Une tâche existante dit son retard au-dessus du nom. */
  deadline?: string;
  completed: boolean;
}

/**
 * Le nom, titre de la fiche mobile (maquette 398) : en grand sur la couleur, et
 * il passe à la ligne. Un `textarea` calé sur un double invisible : la hauteur
 * suit le texte sans mesure en JS.
 */
const TaskTitleField: React.FC<Props> = ({ value, onChange, inputRef, boxRef, shaking, invalid, isCreating, deadline, completed }) => {
  const { t } = useT('taskModal');
  const placeholder = t('form.namePlaceholder');
  return (
    <div className="m-on-tone pb-6 pt-4">
      {!isCreating && isTaskOverdue(deadline, completed) && <p className="mb-1 text-body font-medium first-letter:uppercase">{formatLate(deadline)}</p>}
      <div ref={boxRef} className={`m-headline grid rounded-xl transition-[box-shadow] ${shaking ? 'ring-2 ring-[rgb(var(--color-text-primary))]' : ''}`}>
        <span aria-hidden="true" className="invisible whitespace-pre-wrap [grid-area:1/1]">{`${value || placeholder} `}</span>
        <textarea
          ref={inputRef}
          rows={1}
          enterKeyHint="done"
          value={value}
          // Un nom tient sur une ligne en base : Entrée valide la saisie, un collage perd ses retours.
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
          onChange={(e) => onChange(e.target.value.replace(/\s*\n+\s*/g, ' '))}
          placeholder={placeholder}
          aria-label={placeholder}
          aria-invalid={invalid || undefined}
          autoFocus={isCreating}
          style={{ border: 'none' }}
          className="m-title-input no-input-chrome w-full resize-none overflow-hidden bg-transparent p-0 [grid-area:1/1] placeholder:text-[rgb(var(--color-text-primary)/0.7)] focus:outline-none focus:ring-0"
        />
      </div>
    </div>
  );
};

export default TaskTitleField;
