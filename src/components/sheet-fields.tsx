// Le haut d'une fenêtre de création ou de réglage, au style de la fiche de
// tâche : un titre en grand et une description, sans cadre.
import { useLayoutEffect, useRef } from 'react';
import DescriptionField from '@/components/DescriptionField';

/** Colonne de lecture à gauche, réglages à droite ; une colonne sur téléphone. */
export const SHEET_GRID = 'min-h-0 flex-1 overflow-y-auto overscroll-contain md:grid md:grid-cols-[minmax(0,1fr)_272px]';
export const SHEET_SIDE = 'px-4 md:mb-2 md:border-y md:border-l md:border-[rgb(var(--color-border))] md:bg-[rgb(var(--color-background))] md:px-5 md:py-4 md:space-y-4 md:rounded-l-2xl';

export const SheetTitleField = ({ id, label, value, onChange, placeholder, autoFocus, onSubmit, maxLength, invalid, readOnly }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  onSubmit?: () => void;
  maxLength?: number;
  invalid?: boolean;
  readOnly?: boolean;
}) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  // Un titre long passe à la ligne au lieu de se couper : hauteur = contenu.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <div>
      <label htmlFor={id} className="sr-only">{label}</label>
      <textarea
        ref={ref}
        id={id}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onSubmit?.();
        }}
        placeholder={placeholder}
        autoFocus={autoFocus}
        maxLength={maxLength}
        aria-invalid={invalid}
        readOnly={readOnly}
        className="m-sheet-title no-input-chrome w-full resize-none overflow-hidden bg-transparent px-0 py-1.5 md:py-0 text-title font-bold leading-8 tracking-tight text-[rgb(var(--color-text-primary))] placeholder:text-[rgb(var(--color-text-muted))] focus:outline-none"
      />
    </div>
  );
};

export const SheetDescriptionField = ({ id, label, value, onChange, placeholder }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) => (
  <div>
    <label htmlFor={id} className="sr-only">{label}</label>
    <DescriptionField
      id={id}
      value={value}
      onChange={onChange}
      autoGrow
      placeholder={placeholder}
      expandedTitle={label}
      className="no-input-chrome w-full resize-none bg-transparent px-0 py-2.5 md:py-0 text-sm leading-relaxed text-[rgb(var(--color-text-primary))] placeholder:text-[rgb(var(--color-text-muted))] focus:outline-none"
    />
  </div>
);
