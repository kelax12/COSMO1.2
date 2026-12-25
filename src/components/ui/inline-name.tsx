// Renommer SUR PLACE : le nom devient un champ de même taille, au même endroit.
// Entrée ou un clic ailleurs enregistre, Échap annule ; vide ou inchangé n'écrit rien.
import { useRef, useState } from 'react';
import { INLINE_CELL } from './inline-edit';

interface InlineNameProps {
  value: string;
  /** Nom accessible au repos (« Renommer … »). */
  triggerLabel: string;
  /** Nom accessible du champ. */
  inputLabel: string;
  disabledReason?: string;
  onSave: (name: string) => void;
}

export const InlineName = ({ value, triggerLabel, inputLabel, disabledReason, onSave }: InlineNameProps) => {
  const [draft, setDraft] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Entrée et Échap retirent le champ, ce qui déclenche aussi `blur` : une seule sortie compte.
  const done = useRef(false);

  const finish = (save: boolean, refocus: boolean) => {
    if (done.current) return;
    done.current = true;
    const next = (draft ?? '').trim();
    setDraft(null);
    if (save && next && next !== value) onSave(next);
    if (refocus) requestAnimationFrame(() => buttonRef.current?.focus());
  };

  if (draft === null) {
    return (
      <button
        ref={buttonRef}
        type="button"
        disabled={!!disabledReason}
        title={disabledReason ?? value}
        aria-label={triggerLabel}
        onClick={() => { done.current = false; setDraft(value); }}
        className={`${INLINE_CELL} min-w-0 cursor-text`}
      >
        <span className="truncate">{value}</span>
      </button>
    );
  }
  return (
    <input
      autoFocus
      value={draft}
      maxLength={200}
      aria-label={inputLabel}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
      onBlur={() => finish(true, false)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
        e.preventDefault();
        e.stopPropagation();
        finish(e.key === 'Enter', true);
      }}
      style={{ width: `${Math.max(draft.length + 3, 16)}ch` }}
      className="no-input-chrome min-w-0 max-w-full rounded-md bg-[rgb(var(--color-hover))] px-1.5 py-1 font-[inherit] text-[length:inherit] text-[rgb(var(--color-text-primary))] outline-none"
    />
  );
};
