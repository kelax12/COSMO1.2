// Affichage du bloc « Liens », sans aucune donnée ni règle : une retouche
// visuelle se fait ici et dans `AddLinkForm`.
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link2, Plus, X } from 'lucide-react';
import { MAX_LINKS, safeHref, siteOf, type TeamLink } from '@/modules/team-attachments';
import type { LinkRights } from '@/modules/team-attachments/rules';
import type { RemovalState } from '@/modules/team-attachments/removal-queue';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import AddLinkForm, { type NewLink } from './AddLinkForm';

export interface TeamLinksViewProps {
  /** `card` : page projet. `compact` : fiche de tâche, où « Enregistrer » est déjà le bouton bleu. */
  variant: 'card' | 'compact';
  links: TeamLink[];
  loadFailed: boolean;
  onRetry: () => void;
  rights: LinkRights;
  removals: ReadonlyMap<string, RemovalState>;
  /** `undefined` : auteur parti, la ligne reste sans nom. */
  authorOf: (link: TeamLink) => string | undefined;
  adding: boolean;
  /** Rejette si le lien n'a pas été ajouté. */
  onAdd: (link: NewLink) => Promise<void>;
  onRemove: (link: TeamLink) => void;
  onUndo: (id: string) => void;
}

const TEXT_BUTTON = 'inline-flex items-center gap-1 min-h-11 md:min-h-9 px-2 rounded-lg text-[13px] font-semibold text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))]';
const MUTED = 'text-[13px] text-[rgb(var(--color-text-muted))]';

const dateOf = (iso: string) => {
  const date = new Date(iso);
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  return formatDate(date, { day: 'numeric', month: 'short', year });
};

interface LinkRowProps {
  link: TeamLink;
  author: string | undefined;
  /** Revient d'un « Annuler » : le focus retourne sur son bouton. */
  focusRemove: boolean;
  onRemove?: () => void;
}

const LinkRow = ({ link, author, focusRemove, onRemove }: LinkRowProps) => {
  const { t } = useT('teamLinks');
  const removeRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { if (focusRemove) removeRef.current?.focus(); }, [focusRemove]);
  const site = siteOf(link.url);
  const name = link.title ?? site;
  const href = safeHref(link.url);
  const text = (
    <>
      <span className="block truncate text-sm font-medium text-[rgb(var(--color-text-primary))] group-hover:underline">{name}</span>
      <span className="block truncate text-xs text-[rgb(var(--color-text-muted))]">
        {[site, author, dateOf(link.createdAt)].filter(Boolean).join(' · ')}
      </span>
    </>
  );
  return (
    <li className="flex items-center gap-2.5 min-h-[52px] md:min-h-12 pl-2">
      <Link2 size={16} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" title={name} className="group flex-1 min-w-0 rounded-lg py-1">
          {text}
          <span className="sr-only"> {t('newTab')}</span>
        </a>
      ) : <span className="flex-1 min-w-0 py-1">{text}</span>}
      {onRemove && (
        <button
          ref={removeRef}
          type="button"
          onClick={onRemove}
          aria-label={t('remove', { name })}
          className="shrink-0 w-11 h-11 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))] hover:text-red-600"
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </li>
  );
};

/** À la place de la ligne, 8 secondes. Prend le focus, et le rend si elle disparaît avec. */
const RemovedRow = ({ name, onUndo, onFocusLost }: { name: string; onUndo: () => void; onFocusLost: () => void }) => {
  const { t } = useT('teamLinks');
  const undoRef = useRef<HTMLButtonElement>(null);
  const lostRef = useRef(onFocusLost);
  useLayoutEffect(() => { lostRef.current = onFocusLost; });
  useLayoutEffect(() => {
    const button = undoRef.current;
    button?.focus();
    return () => { if (document.activeElement === button) lostRef.current(); };
  }, []);
  return (
    <li className="flex items-center justify-between gap-2 min-h-[52px] md:min-h-12 px-2 bg-[rgb(var(--color-hover))] text-sm text-[rgb(var(--color-text-secondary))]">
      <span>{t('removed')}</span>
      <button ref={undoRef} type="button" onClick={onUndo} aria-label={t('undoAria', { name })} className={TEXT_BUTTON}>
        {t('undo')}
      </button>
    </li>
  );
};

const TeamLinksView = ({
  variant, links, loadFailed, onRetry, rights, removals, authorOf, adding, onAdd, onRemove, onUndo,
}: TeamLinksViewProps) => {
  const { t } = useT('teamLinks');
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [restored, setRestored] = useState<string>();
  const [said, setSaid] = useState('');

  const shown = links.filter((l) => removals.get(l.id) !== 'sending');
  const count = shown.filter((l) => !removals.has(l.id)).length;
  const full = count >= MAX_LINKS;
  if (!loadFailed && !rights.canAdd && shown.length === 0) return null;

  const close = () => {
    setOpen(false);
    // Le bouton n'existe qu'après le rendu qui referme le champ.
    setTimeout(() => (addRef.current ?? titleRef.current)?.focus(), 0);
  };

  return (
    <section
      aria-labelledby={titleId}
      data-guide-id="team-links"
      className={variant === 'card'
        ? 'rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-2'
        : 'border-t border-[rgb(var(--color-border))] pt-2'}
    >
      <h3 id={titleId} ref={titleRef} tabIndex={-1} className="px-2 py-1.5 text-sm font-bold text-[rgb(var(--color-text-primary))] outline-none">
        {t('title')} {!loadFailed && <span className="font-normal text-[rgb(var(--color-text-muted))]">({count})</span>}
      </h3>
      {/* Toujours monté : un lecteur d'écran n'annonce que ce qui CHANGE. */}
      <p role="status" className="sr-only">{said}</p>

      {loadFailed && (
        <p className={`${MUTED} px-2 flex items-center flex-wrap gap-x-1`}>
          {t('loadFailed')}
          <button type="button" onClick={onRetry} className={TEXT_BUTTON}>{t('retry')}</button>
        </p>
      )}

      {shown.length > 0 && (
        <ul className="divide-y divide-[rgb(var(--color-border))]/60">
          {shown.map((link) => (removals.has(link.id) ? (
            <RemovedRow
              key={link.id}
              name={link.title ?? siteOf(link.url)}
              onUndo={() => { setRestored(link.id); setSaid(t('restored')); onUndo(link.id); }}
              onFocusLost={() => titleRef.current?.focus()}
            />
          ) : (
            <LinkRow
              key={link.id}
              link={link}
              author={authorOf(link)}
              focusRemove={restored === link.id}
              onRemove={rights.canRemove(link) ? () => { setRestored(undefined); setSaid(t('removedHint')); onRemove(link); } : undefined}
            />
          )))}
        </ul>
      )}

      {!loadFailed && rights.canAdd && (
        <>
          {shown.length === 0 && !open && <p className={`${MUTED} px-2 pb-1`}>{t('empty')}</p>}
          {full && <p className={`${MUTED} px-2 py-1.5`}>{t('full', { max: MAX_LINKS })}</p>}
          {!full && open && (
            <AddLinkForm
              primary={variant === 'card'}
              pending={adding}
              onAdd={async (link) => { setSaid(''); await onAdd(link); setSaid(t('added')); }}
              onClose={close}
              onFocusLost={() => titleRef.current?.focus()}
            />
          )}
          {!full && !open && (
            <button ref={addRef} type="button" onClick={() => setOpen(true)} className={TEXT_BUTTON}>
              <Plus size={14} aria-hidden="true" />
              {t('add')}
            </button>
          )}
        </>
      )}
    </section>
  );
};

export default TeamLinksView;
