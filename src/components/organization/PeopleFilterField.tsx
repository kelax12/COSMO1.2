import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import type { OrgMember } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import MemberAvatar from './MemberAvatar';
import MemberPickList from './MemberPickList';

interface PeopleFilterFieldProps {
  members: OrgMember[];
  value: string[];
  onChange: (userIds: string[]) => void;
  currentUserId?: string;
  label: string;
}

/**
 * Filtre par personnes : un champ où l'on cherche, les personnes choisies
 * dedans, la liste (`MemberPickList`) dessous. La liste reste dans le flux du
 * DOM, sans portail : dans la feuille mobile, le piège de focus la garderait
 * hors d'atteinte. Sur mobile elle pousse la suite au lieu d'être coupée.
 */
const PeopleFilterField = ({ members, value, onChange, currentUserId, label }: PeopleFilterFieldProps) => {
  const { t } = useT('portfolio');
  const { t: org } = useT('org');
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const close = () => { setOpen(false); setQuery(''); };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    // `window` en capture : passe avant l'Échap de la feuille mobile, qui
    // écoute `document`. La première touche ferme la liste, pas la feuille.
    const onEscape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
      input.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onEscape, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onEscape, true);
    };
  }, [open]);

  /** Flèches : du champ à la première personne, puis d'une ligne à l'autre. */
  const onArrow = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    if (!open) { setOpen(true); return; }
    const rows = [...(root.current?.querySelectorAll<HTMLElement>('[data-people-list] button') ?? [])];
    const next = rows.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) input.current?.focus();
    else rows[Math.min(next, rows.length - 1)]?.focus();
  };

  const people = [...members].sort((a, b) => Number(b.userId === currentUserId) - Number(a.userId === currentUserId));
  const nameOf = (id: string) => (id === currentUserId
    ? t('lot7Tasks.you')
    : members.find((m) => m.userId === id)?.displayName ?? t('lot7Tasks.notFound'));

  return (
    <div
      ref={root}
      className="relative md:max-w-xl"
      onKeyDown={onArrow}
      // Tabuler hors du champ ferme la liste.
      onBlur={(e) => { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close(); }}
    >
      <div className="flex flex-wrap items-center gap-1 min-h-11 md:min-h-9 px-2 py-1 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] focus-within:border-[rgb(var(--color-accent-solid))]">
        <Search size={14} className="ml-1 shrink-0 text-[rgb(var(--color-text-muted))]" aria-hidden="true" />
        {value.map((id) => (
          <button
            key={id}
            type="button"
            aria-label={t('lot7Tasks.removePerson', { name: nameOf(id) })}
            onClick={() => { onChange(value.filter((v) => v !== id)); input.current?.focus(); }}
            className="inline-flex items-center gap-1.5 max-w-full min-h-11 md:min-h-7 px-2 rounded-full text-sm font-medium bg-[rgb(var(--color-chip-bg))] text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
          >
            <MemberAvatar avatar={members.find((m) => m.userId === id)?.avatar} name={nameOf(id)} size={18} />
            <span className="truncate">{nameOf(id)}</span>
            <X size={13} className="shrink-0" aria-hidden="true" />
          </button>
        ))}
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-haspopup="true"
          aria-controls={open ? listId : undefined}
          autoComplete="off"
          value={query}
          onClick={() => setOpen(true)}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          placeholder={org('assign.memberSearch')}
          className="flex-1 min-w-24 h-9 md:h-7 px-1 no-input-chrome bg-transparent text-sm text-[rgb(var(--color-text-primary))] outline-none"
        />
      </div>
      {open && (
        <div
          id={listId}
          data-people-list=""
          className="mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] md:absolute md:inset-x-0 md:top-full md:z-30 md:shadow-lg"
        >
          <MemberPickList members={people} value={value} onChange={onChange} currentUserId={currentUserId} label={label} query={query} />
        </div>
      )}
    </div>
  );
};

export default PeopleFilterField;
