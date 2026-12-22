// Ajout d'un lien : une ligne dépliée à la place du bouton, empilée sur mobile.
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { MAX_LINKS, MAX_TITLE_LENGTH, normalizeUrl } from '@/modules/team-attachments';
import { useT } from '@/i18n/useT';

export interface NewLink {
  url: string;
  title: string | null;
}

interface AddLinkFormProps {
  /** « Ajouter » est le bouton bleu de la vue. */
  primary: boolean;
  pending: boolean;
  onAdd: (link: NewLink) => Promise<void>;
  onClose: () => void;
  /** Le champ disparaît avec le focus dedans : 20e lien ajouté. */
  onFocusLost: () => void;
}

const INPUT = 'min-w-0 h-11 md:h-9 px-2.5 rounded-lg border bg-[rgb(var(--color-surface))] text-base md:text-sm text-[rgb(var(--color-text-primary))] text-ellipsis focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))]';

type Refusal = 'invalid' | 'tooLong' | 'full' | 'failed';

const AddLinkForm = ({ primary, pending, onAdd, onClose, onFocusLost }: AddLinkFormProps) => {
  const { t } = useT('teamLinks');
  const errorId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [refusal, setRefusal] = useState<Refusal>();
  // `pending` n'arrive qu'au rendu suivant : deux Entrée rapprochées passeraient.
  const busy = useRef(false);
  const lostRef = useRef(onFocusLost);

  useLayoutEffect(() => { lostRef.current = onFocusLost; });
  useLayoutEffect(() => {
    const group = groupRef.current;
    urlRef.current?.focus();
    return () => { if (group?.contains(document.activeElement)) lostRef.current(); };
  }, []);

  const refuse = (reason: Refusal) => {
    setRefusal(reason);
    urlRef.current?.focus();
  };

  const submit = async () => {
    if (busy.current) return;
    const result = normalizeUrl(url);
    if ('error' in result) return refuse(result.error);
    busy.current = true;
    setRefusal(undefined);
    try {
      await onAdd({ url: result.url, title: title.trim() || null });
      setUrl('');
      setTitle('');
      urlRef.current?.focus();
    } catch (error) {
      refuse((error as { code?: string }).code === 'attachment_limit' ? 'full' : 'failed');
    } finally {
      busy.current = false;
    }
  };

  // Entrée ajoute le lien sans enregistrer la tâche ; Échap referme le champ,
  // pas la fiche (`use-modal-a11y` respecte `preventDefault`).
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      event.stopPropagation();
      void submit();
    }
  };

  const message = refusal && t(`refusal.${refusal}`, { max: MAX_LINKS });
  const onUrl = refusal === 'invalid' || refusal === 'tooLong';

  return (
    <div ref={groupRef} role="group" aria-label={t('add')} onKeyDown={onKeyDown} className="p-2">
      <div className="grid grid-cols-[minmax(0,1fr)_2.75rem] gap-2 md:flex md:items-center">
        <input
          ref={urlRef}
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={url}
          onChange={(e) => { setUrl(e.target.value); setRefusal(undefined); }}
          aria-label={t('urlLabel')}
          aria-invalid={onUrl || undefined}
          aria-describedby={refusal ? errorId : undefined}
          placeholder={t('urlPlaceholder')}
          className={`${INPUT} col-span-2 md:flex-[2] ${onUrl ? 'border-red-600' : 'border-[rgb(var(--color-border))]'}`}
        />
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={MAX_TITLE_LENGTH}
          aria-label={t('titleLabel')}
          placeholder={t('titleLabel')}
          className={`${INPUT} col-span-2 md:flex-1 border-[rgb(var(--color-border))]`}
        />
        <button
          type="button"
          onClick={() => void submit()}
          aria-disabled={pending}
          className={`h-11 md:h-9 px-3.5 rounded-lg text-[13px] font-semibold ${pending ? 'opacity-60' : ''} ${primary
            ? 'bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))]'
            : 'border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]'}`}
        >
          {t('submit')}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className="h-11 w-11 md:h-9 md:w-9 shrink-0 flex items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))]"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {message && <p id={errorId} role="alert" className="pt-1.5 text-[13px] text-red-700 dark:text-red-400">{message}</p>}
    </div>
  );
};

export default AddLinkForm;
