// ═══════════════════════════════════════════════════════════════════
// Liste de la boîte de réception : groupes « Nouveau » / « Plus tôt »,
// une ligne par élément (avatar, phrase, date, actions), aperçu dépliable
// d'une tâche partagée, « Tout accepter » par groupe, clavier (flèches, A, R).
// Ne déclenche rien : chaque réponse remonte par `onRespond`.
// ═══════════════════════════════════════════════════════════════════
import { useState, type KeyboardEvent } from 'react';
import { formatDistanceToNowStrict } from 'date-fns';
import { AtSign, Calendar, ChevronDown, Circle, Flag, ListChecks, Tag } from 'lucide-react';
import { getDateLocale } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import MemberAvatar from '@/components/organization/MemberAvatar';
import { isFresh, type InboxFeedItem } from './feed';

interface InboxFeedProps {
  items: InboxFeedItem[];
  seenAt: number | null;
  onRespond: (batch: { item: InboxFeedItem; accept: boolean }[]) => void;
  /** Une ligne vient d'être ouverte : la boîte se ferme. */
  onNavigate?: () => void;
}

const ago = (iso?: string | null) =>
  iso ? formatDistanceToNowStrict(new Date(iso), { locale: getDateLocale(), addSuffix: true }) : '';

const BTN =
  'h-8 max-md:h-10 px-3 rounded-lg text-caption sm:text-xs max-md:text-label font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]';
const BTN_PRIMARY = `${BTN} bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))]`;
const BTN_GHOST = `${BTN} border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]`;

/** Objet de la ligne (tâche, liste) ; une tâche se déplie sur son aperçu. */
function RowObject({ item, expanded, onToggle }: { item: InboxFeedItem; expanded: boolean; onToggle: () => void }) {
  const ov = useT('overlays');
  if (!item.object) return null;
  const ObjectIcon = item.objectKind === 'list' ? ListChecks : Circle;
  return (
    <>
        {(
          item.detail ? (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={expanded}
              aria-label={ov.t(expanded ? 'inbox.hideDetails' : 'inbox.showDetails', { name: item.object })}
              title={item.object}
              className="mt-1.5 w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[rgb(var(--color-surface))] border border-[rgb(var(--color-border))] text-left text-label sm:text-sm text-[rgb(var(--color-text-primary))] hover:border-[rgb(var(--color-border-strong,var(--color-border)))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
            >
              <ObjectIcon size={14} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
              <span className="truncate flex-1">{item.object}</span>
              <ChevronDown size={14} aria-hidden="true" className={`shrink-0 text-[rgb(var(--color-text-muted))] transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>
          ) : (
            <p
              title={item.object}
              className="mt-1.5 flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[rgb(var(--color-surface))] border border-[rgb(var(--color-border))] text-label sm:text-sm text-[rgb(var(--color-text-primary))]"
            >
              <ObjectIcon size={14} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
              <span className="truncate">{item.object}</span>
            </p>
          )
        )}

        {expanded && item.detail && (
          <div className="mt-2 p-2.5 rounded-lg border border-[rgb(var(--color-border))] text-caption sm:text-xs text-[rgb(var(--color-text-secondary))]">
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1"><Calendar size={12} aria-hidden="true" />{item.detail.deadline || ov.t('inbox.noDeadline')}</span>
              {item.detail.category && <span className="inline-flex items-center gap-1"><Tag size={12} aria-hidden="true" />{item.detail.category}</span>}
              {item.detail.priority !== undefined && (
                <span className="inline-flex items-center gap-1"><Flag size={12} aria-hidden="true" />{ov.t('inbox.priority', { value: item.detail.priority })}</span>
              )}
            </div>
            {item.detail.description && <p className="mt-1.5 line-clamp-3">{item.detail.description}</p>}
          </div>
        )}

    </>
  );
}

function InboxRow({
  item,
  fresh,
  expanded,
  onToggle,
  onRespond,
  onOpen,
}: {
  item: InboxFeedItem;
  fresh: boolean;
  expanded: boolean;
  onToggle: () => void;
  onRespond: (accept: boolean) => void;
  onOpen?: () => void;
}) {
  const ov = useT('overlays');
  const when = ago(item.at);
  const sentence = <><span className="font-semibold text-[rgb(var(--color-text-primary))]">{item.actor}</span> {item.verb}</>;

  return (
    <div
      data-inbox-row
      data-testid={item.testId}
      tabIndex={0}
      aria-label={`${item.actor} ${item.verb}${item.object ? ` : ${item.object}` : ''}`}
      className="group relative flex gap-3 px-4 py-3 border-b border-[rgb(var(--color-border))] last:border-b-0 hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:bg-[rgb(var(--color-hover))] transition-colors"
    >
      {fresh && (
        <span
          className="absolute left-1.5 top-[1.6rem] w-1.5 h-1.5 rounded-full bg-[rgb(var(--color-accent))]"
          aria-label={ov.t('inbox.unread')}
          role="img"
        />
      )}
      <span className="shrink-0" aria-hidden="true">
        {item.anonymous ? (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-secondary))]"><AtSign size={14} /></span>
        ) : <MemberAvatar avatar={item.avatar} name={item.actor} size={32} />}
      </span>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className="text-label sm:text-sm leading-snug text-[rgb(var(--color-text-secondary))]">
            {onOpen ? (
              // `after:inset-0` : toute la ligne ouvre, les autres boutons passent au-dessus.
              <button type="button" onClick={onOpen} className="text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:underline">
                {sentence}
              </button>
            ) : sentence}
          </p>
          {when && (
            <span className="shrink-0 pt-0.5 text-caption text-[rgb(var(--color-text-muted))] whitespace-nowrap">{when}</span>
          )}
        </div>

        <RowObject item={item} expanded={expanded} onToggle={onToggle} />

        {(item.meta || item.badge) && (
          <p className="mt-1 flex items-center gap-1.5 text-caption sm:text-xs text-[rgb(var(--color-text-muted))] min-w-0">
            {item.badge && (
              <span
                data-testid="inbox-mention-space"
                className="inline-flex max-w-[60%] truncate rounded-md px-1.5 py-0.5 font-semibold bg-[rgb(var(--color-accent)/0.12)] text-[rgb(var(--color-accent))]"
              >
                {item.badge}
              </span>
            )}
            {item.meta && <span className="truncate">{item.meta}</span>}
          </p>
        )}

        <div className={`relative z-10 flex w-fit gap-1.5 ${item.primary ? 'mt-2' : ''}`}>
          {item.primary && (
            <button type="button" onClick={() => onRespond(true)} aria-label={item.primary.aria} className={item.secondary ? BTN_PRIMARY : BTN_GHOST}>
              {item.primary.label}
            </button>
          )}
          {item.secondary && (
            <button type="button" onClick={() => onRespond(false)} aria-label={item.secondary.aria} className={BTN_GHOST}>
              {item.secondary.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const InboxFeed = ({ items, seenAt, onRespond, onNavigate }: InboxFeedProps) => {
  const ov = useT('overlays');
  const { t: tTasks } = useT('tasks');
  const [expanded, setExpanded] = useState<string | null>(null);

  const fresh = items.filter((i) => isFresh(i, seenAt));
  const earlier = items.filter((i) => !isFresh(i, seenAt));

  const openItem = (item: InboxFeedItem) => {
    onNavigate?.();
    item.open?.();
  };

  /** Entrée ouvre la ligne focalisée, A et R y répondent. */
  const onRowKey = (e: KeyboardEvent<HTMLDivElement>, rows: HTMLElement[], row: HTMLElement) => {
    const item = [...fresh, ...earlier][rows.indexOf(row)];
    const key = e.key.toLowerCase();
    if (key === 'enter' && item?.open) {
      e.preventDefault();
      openItem(item);
      return;
    }
    if (key !== 'a' && key !== 'r') return;
    if (!item || !item.primary || (key === 'r' && !item.secondary)) return;
    e.preventDefault();
    (rows[rows.indexOf(row) + 1] ?? rows[rows.indexOf(row) - 1])?.focus();
    onRespond([{ item, accept: key === 'a' }]);
  };

  // Flèches : d'une ligne à l'autre. A / R : répondre à la ligne focalisée
  // (seulement quand le focus est SUR la ligne, jamais dans un de ses boutons).
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-inbox-row]')];
    const row = target.closest<HTMLElement>('[data-inbox-row]');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!rows.length) return;
      e.preventDefault();
      const i = row ? rows.indexOf(row) : -1;
      const next = e.key === 'ArrowDown' ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1);
      rows[next]?.focus();
      return;
    }
    if (!row || target !== row || e.ctrlKey || e.metaKey || e.altKey) return;
    onRowKey(e, rows, row);
  };

  const group = (label: string, list: InboxFeedItem[]) => {
    if (!list.length) return null;
    // Jamais d'acceptation groupée pour l'entreprise : faire entrer quelqu'un
    // (adhésion) ou rejoindre une organisation (invitation) se décide ligne à ligne.
    const decisions = list.filter((i) => i.secondary && i.source !== 'org');
    return (
      <section aria-label={label}>
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <h3 className="text-caption sm:text-xs font-medium text-[rgb(var(--color-text-muted))]">{label}</h3>
          {decisions.length > 1 && (
            <button
              type="button"
              onClick={() => onRespond(decisions.map((item) => ({ item, accept: true })))}
              className="text-caption sm:text-xs max-md:text-label max-md:min-h-touch font-semibold text-[rgb(var(--color-accent))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))] rounded"
            >
              {tTasks('inbox.acceptAll')}
            </button>
          )}
        </div>
        {list.map((item) => (
          <InboxRow
            key={item.key}
            item={item}
            fresh={list === fresh}
            onOpen={item.open && (() => openItem(item))}
            expanded={expanded === item.key}
            onToggle={() => setExpanded((k) => (k === item.key ? null : item.key))}
            onRespond={(accept) => onRespond([{ item, accept }])}
          />
        ))}
      </section>
    );
  };

  return (
    // Les ordres de lecture et de clavier coïncident : « Nouveau » puis « Plus tôt ».
    <div onKeyDown={onKeyDown}>
      {group(ov.t('inbox.groupNew'), fresh)}
      {group(ov.t('inbox.groupEarlier'), earlier)}
    </div>
  );
};

export default InboxFeed;
