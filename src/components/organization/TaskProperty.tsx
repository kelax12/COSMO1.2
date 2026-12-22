// Une propriété de la fiche de tâche : au repos on lit la valeur, un clic déplie
// les choix JUSTE DESSOUS, sur téléphone comme sur grand écran. Un choix trop
// large pour la colonne (le calendrier) s'ouvre dans sa pop-up (`popup`).
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import TaskPopup from './TaskPopup';

interface TaskPropertyProps {
  id?: string;
  guideId?: string;
  label: string;
  /** Ce qui se lit au repos. */
  value: ReactNode;
  open: boolean;
  onToggle: () => void;
  /** Lecture seule : la valeur, sans bouton. */
  readOnly?: boolean;
  /** `header` : une ligne discrète, libellé lu par les lecteurs d'écran seulement (le projet). */
  variant?: 'row' | 'header';
  /** Choix dans une pop-up dédiée au lieu d'être dépliés sous la valeur. */
  popup?: boolean;
  /** Reçoit de quoi refermer en rendant le focus à la valeur. */
  children: (close: () => void) => ReactNode;
}

const ROW = 'flex w-full items-center gap-3 min-h-12 py-2 text-left md:block md:min-h-0 md:rounded-lg md:-mx-2 md:w-[calc(100%+1rem)] md:px-2 md:py-1.5';
const HEADER = 'flex max-w-full items-center gap-2 min-h-11 px-2 -mx-2 rounded-lg text-left text-label text-[rgb(var(--color-text-muted))]';
const FOCUS = 'transition-colors hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]';

const TaskProperty = ({ id, guideId, label, value, open, onToggle, readOnly = false, variant = 'row', popup = false, children }: TaskPropertyProps) => {
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const header = variant === 'header';
  // Un clic ailleurs dans la fiche replie, en gardant le choix. `click` et non
  // `pointerdown` : replier avant la fin du geste déplacerait la cible sous le doigt.
  useEffect(() => {
    const dialog = open && !popup ? boxRef.current?.closest('[role=dialog]') : null;
    if (!dialog) return;
    const onClick = (e: Event) => { if (!boxRef.current?.contains(e.target as Node)) onToggle(); };
    dialog.addEventListener('click', onClick, true);
    return () => dialog.removeEventListener('click', onClick, true);
  }, [open, popup, onToggle]);
  const close = () => {
    onToggle();
    buttonRef.current?.focus();
  };
  const content = (
    <>
      <span className={header ? 'sr-only' : 'shrink-0 text-label text-[rgb(var(--color-text-muted))] md:block'}>{label} </span>
      <span className={header ? 'min-w-0 truncate' : 'min-w-0 flex-1 text-right text-sm font-medium text-[rgb(var(--color-text-primary))] md:mt-0.5 md:block md:text-left'}>
        {value}
      </span>
    </>
  );
  const box = header ? HEADER : ROW;
  return (
    <div ref={boxRef} data-guide-id={guideId} className={header ? 'min-w-0' : 'border-b border-[rgb(var(--color-border))] md:border-0'}>
      {readOnly ? <div className={box}>{content}</div> : (
        <button ref={buttonRef} id={id} type="button" aria-haspopup={popup ? 'dialog' : undefined} aria-expanded={open} aria-controls={open && !popup ? panelId : undefined} onClick={onToggle} className={`${box} ${FOCUS}`}>
          {content}
          {!header && <ChevronRight size={16} aria-hidden="true" className={`shrink-0 text-[rgb(var(--color-text-muted))] transition-transform md:hidden ${open ? 'rotate-90' : ''}`} />}
        </button>
      )}
      {open && !readOnly && popup && <TaskPopup title={label} onClose={close} size="fit">{children(close)}</TaskPopup>}
      {open && !readOnly && !popup && (
        <div id={panelId} className="mb-3 mt-1 overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]">
          {children(close)}
        </div>
      )}
    </div>
  );
};

export interface TaskChoice<T> {
  value: T;
  label: string;
  /** Classe de fond de la pastille. */
  dot?: string;
}

/** Les valeurs possibles, une par ligne, la courante cochée. */
export function TaskChoices<T extends string | number>({ label, choices, current, onPick, children }: {
  label: string;
  choices: TaskChoice<T>[];
  current: T | null;
  onPick: (value: T) => void;
  /** Ligne ajoutée sous les choix (« Créer un projet »). */
  children?: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className="max-h-72 overflow-y-auto p-1">
      {choices.map((c) => (
        <button
          key={c.value}
          type="button"
          aria-pressed={c.value === current}
          onClick={() => onPick(c.value)}
          className={`flex w-full items-center gap-2.5 min-h-11 md:min-h-9 px-2.5 rounded-lg text-left text-sm text-[rgb(var(--color-text-primary))] ${c.value === current ? 'font-semibold' : ''} ${FOCUS}`}
        >
          {c.dot && <span className={`h-2 w-2 shrink-0 rounded-full ${c.dot}`} aria-hidden="true" />}
          <span className="min-w-0 flex-1 truncate">{c.label}</span>
          {c.value === current && <Check size={16} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent))]" />}
        </button>
      ))}
      {children}
    </div>
  );
}

export default TaskProperty;
