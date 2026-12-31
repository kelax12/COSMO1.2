import React from 'react';
import { cn } from '@/lib/utils';

interface Props {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  inputRef?: React.Ref<HTMLTextAreaElement>;
  /** Conteneur à secouer quand le nom manque (`useInvalidShake`). */
  boxRef?: React.Ref<HTMLDivElement>;
  shaking?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  readOnly?: boolean;
  /** Ligne au-dessus du nom : un retard, un contexte. */
  caption?: React.ReactNode;
  className?: string;
}

/**
 * Le nom, titre d'une fiche mobile (maquette 398) : en grand sur la couleur, et
 * il passe à la ligne. Un `textarea` calé sur un double invisible : la hauteur
 * suit le texte sans mesure en JS.
 */
const ToneTitleField: React.FC<Props> = ({
  id, value, onChange, placeholder, label, inputRef, boxRef, shaking, invalid, autoFocus, readOnly, caption, className,
}) => (
  <div className={cn('m-on-tone pb-6 pt-4', className)}>
    {caption && <p className="mb-1 text-body font-medium first-letter:uppercase">{caption}</p>}
    <div ref={boxRef} className={`m-headline grid rounded-xl transition-[box-shadow] ${shaking ? 'ring-2 ring-[rgb(var(--color-text-primary))]' : ''}`}>
      <span aria-hidden="true" className="invisible whitespace-pre-wrap [grid-area:1/1]">{`${value || placeholder} `}</span>
      <textarea
        id={id}
        ref={inputRef}
        rows={1}
        enterKeyHint="done"
        value={value}
        readOnly={readOnly}
        // Un nom tient sur une ligne en base : Entrée valide la saisie, un collage perd ses retours.
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
        onChange={(e) => onChange(e.target.value.replace(/\s*\n+\s*/g, ' '))}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={invalid || undefined}
        autoFocus={autoFocus}
        style={{ border: 'none' }}
        className="m-title-input no-input-chrome w-full resize-none overflow-hidden bg-transparent p-0 [grid-area:1/1] placeholder:text-[rgb(var(--color-text-primary)/0.7)] focus:outline-none focus:ring-0"
      />
    </div>
  </div>
);

export default ToneTitleField;
