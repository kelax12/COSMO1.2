import React, { useRef, useState } from 'react';
import { formatDistanceToNowStrict } from 'date-fns';
import { AtSign, Check, ChevronLeft, X } from 'lucide-react';
import { FilterChip, SCROLL_ROW, TouchTarget, haptic } from '@/components/mobile';
import MemberAvatar from '@/components/organization/MemberAvatar';
import { getDateLocale } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { isFresh, type InboxFeedItem, type InboxTab } from './feed';

interface Props {
  /** Tout ce qui attend, puis ce que l'onglet choisi en garde. */
  feed: InboxFeedItem[];
  visible: InboxFeedItem[];
  tab: InboxTab;
  onTab: (tab: InboxTab) => void;
  seenAt: number | null;
  onRespond: (batch: { item: InboxFeedItem; accept: boolean }[]) => void;
  onClose: () => void;
  /** « Mes amis » : ouvert, son contenu remplace la boîte. */
  friends: React.ReactNode;
  managing: boolean;
  onManaging: (managing: boolean) => void;
}

const TABS: InboxTab[] = ['all', 'friends', 'shares', 'org'];
const PILL = 'inline-flex min-h-[50px] items-center justify-center rounded-full px-6 text-body font-semibold';

const ago = (iso?: string | null) =>
  (iso ? formatDistanceToNowStrict(new Date(iso), { locale: getDateLocale(), addSuffix: true }) : '');

const Face: React.FC<{ item: InboxFeedItem; size: number }> = ({ item, size }) => (
  <span aria-hidden="true" className="shrink-0">
    {item.anonymous
      ? <span style={{ width: size, height: size }} className="flex items-center justify-center rounded-full bg-[rgb(var(--color-chip-bg))]"><AtSign size={size * 0.45} /></span>
      : <MemberAvatar avatar={item.avatar} name={item.actor} size={size} />}
  </span>
);

/** Celle à laquelle on répond, en grand sur la couleur, avec tout ce qu'il faut pour décider. */
const InboxFocus: React.FC<{ item: InboxFeedItem; onRespond: (accept: boolean) => void; onOpen?: () => void }> = ({ item, onRespond, onOpen }) => {
  const ov = useT('overlays');
  const { detail } = item;
  const facts = detail
    ? [detail.deadline ?? ov.t('inbox.noDeadline'), detail.category, detail.priority ? ov.t('inbox.priority', { value: detail.priority }) : null].filter(Boolean).join(' · ')
    : item.meta;
  return (
    <section data-inbox-row data-testid={item.testId} aria-label={`${item.actor} ${item.verb}`} className="m-on-tone pb-6 pt-4">
      <div className="flex items-center gap-3">
        <Face item={item} size={52} />
        <p className="text-body">{ago(item.at)}</p>
      </div>
      <h2 className="m-headline-sm mt-3">{item.actor} {item.verb}</h2>
      {item.object && (
        <p data-module="tasks" className="m-tile mt-3 rounded-[20px] px-4 py-3 font-hero text-title font-bold leading-tight tracking-[-0.03em] line-clamp-3">{item.object}</p>
      )}
      {item.badge && <p data-testid="inbox-mention-space" className="mt-2 text-body font-semibold">{item.badge}</p>}
      {facts && <p className="mt-2.5 text-body [overflow-wrap:anywhere]">{facts}</p>}
      {detail?.description && <p className="mt-1.5 text-body line-clamp-3">{detail.description}</p>}
      <div className="mt-5 flex flex-wrap gap-2.5">
        {onOpen && (
          <button type="button" onClick={onOpen} className={`${PILL} bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-background))]`}>{ov.t('inbox.open')}</button>
        )}
        {item.primary && (
          <button
            type="button"
            aria-label={item.primary.aria}
            onClick={() => onRespond(true)}
            className={`${PILL} ${onOpen ? 'bg-[rgb(var(--color-chip-bg))]' : 'bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-background))]'}`}
          >
            {item.primary.label}
          </button>
        )}
        {item.secondary && (
          <button type="button" aria-label={item.secondary.aria} onClick={() => onRespond(false)} className={`${PILL} bg-[rgb(var(--color-chip-bg))]`}>{item.secondary.label}</button>
        )}
      </div>
    </section>
  );
};

/** Une ligne en attente : la toucher la met en tête, ✕ et ✓ y répondent sans l'ouvrir. */
const InboxLine: React.FC<{ item: InboxFeedItem; fresh: boolean; onPick: () => void; onRespond: (accept: boolean) => void }> = ({ item, fresh, onPick, onRespond }) => {
  const ov = useT('overlays');
  return (
    <li data-inbox-row data-testid={item.testId} className="flex items-center gap-1.5 border-t border-[rgb(var(--color-border-muted))] first:border-t-0">
      <button type="button" onClick={onPick} className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 py-2.5 text-left">
        <span className="relative shrink-0">
          <Face item={item} size={44} />
          {fresh && (
            <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full bg-[rgb(var(--color-accent-solid))] ring-2 ring-[rgb(var(--color-background))]">
              <span className="sr-only">{ov.t('inbox.unread')}</span>
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-hero text-headline font-semibold leading-snug tracking-[-0.015em] line-clamp-2">{item.object ?? item.actor}</span>
          <span className="block text-label text-[rgb(var(--color-text-secondary))] line-clamp-2">{item.object ? `${item.actor} ${item.verb}` : item.verb}</span>
        </span>
      </button>
      {item.secondary && (
        <TouchTarget aria-label={item.secondary.aria} onClick={() => onRespond(false)} className="size-11 !rounded-full bg-[rgb(var(--color-chip-page))] text-[rgb(var(--color-text-primary))]">
          <X size={20} strokeWidth={2.4} aria-hidden="true" />
        </TouchTarget>
      )}
      {item.primary && (
        <TouchTarget aria-label={item.primary.aria} onClick={() => onRespond(true)} className="size-11 !rounded-full bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]">
          <Check size={20} strokeWidth={2.8} aria-hidden="true" />
        </TouchTarget>
      )}
    </li>
  );
};

/**
 * La boîte de réception du téléphone, sur le modèle de la page Tâches : une
 * réponse à donner en grand sur la couleur, les suivantes en dessous. Répondre
 * fait monter la suivante. Le contenu et les mutations viennent d'`InboxMenu`.
 */
const InboxMobile: React.FC<Props> = ({ feed, visible, tab, onTab, seenAt, onRespond, onClose, friends, managing, onManaging }) => {
  const ov = useT('overlays');
  const { t: tTasks } = useT('tasks');
  const { t: tCommon } = useT('common');
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const focus = visible.find((item) => item.key === pickedKey) ?? visible[0];
  const rest = visible.filter((item) => item !== focus);
  // Jamais d'acceptation groupée pour l'entreprise : une adhésion se décide une par une.
  const groupable = rest.filter((item) => item.secondary && item.source !== 'org');
  const counts = (key: InboxTab) => (key === 'all' ? feed.length : feed.filter((item) => item.source === key).length);

  const answer = (item: InboxFeedItem, accept: boolean) => { haptic(10); onRespond([{ item, accept }]); };
  const pick = (key: string) => {
    setPickedKey(key);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  return (
    <>
      <div className="m-on-tone flex shrink-0 items-center justify-between gap-2 px-gutter">
        {managing ? (
          <TouchTarget aria-label={ov.t('inbox.backToInbox')} onClick={() => onManaging(false)} className="-ml-3"><ChevronLeft size={28} aria-hidden="true" /></TouchTarget>
        ) : (
          <button type="button" onClick={() => onManaging(true)} className="min-h-touch text-body font-semibold">{ov.t('inbox.myFriends')}</button>
        )}
        <TouchTarget aria-label={tCommon('actions.close')} onClick={onClose} className="-mr-2.5"><X size={24} aria-hidden="true" /></TouchTarget>
      </div>
      <div ref={scrollRef} data-scroll-area className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-gutter">
        {managing ? (
          <>
            <h2 className="m-on-tone m-headline-sm pb-5 pt-1">{ov.t('inbox.myFriends')}</h2>
            <div className="m-sheet">{friends}</div>
          </>
        ) : !focus ? (
          <div className="m-on-tone pb-16 pt-6">
            <h2 className="m-headline">{tTasks('inbox.allClear')}</h2>
            <p className="mt-2 text-body">{ov.t('inbox.allClearHint')}</p>
          </div>
        ) : (
          <>
            <div role="group" aria-label={tTasks('inbox.label')} className={`m-on-tone -mx-gutter flex shrink-0 gap-2 px-gutter pt-1 ${SCROLL_ROW}`}>
              {TABS.filter((key) => key === 'all' || counts(key) > 0).map((key) => (
                <FilterChip key={key} active={tab === key} aria-pressed={tab === key} onClick={() => { setPickedKey(null); onTab(key); }}>
                  {ov.t(`inbox.tab.${key}`)} <span className="tabular-nums">{counts(key)}</span>
                </FilterChip>
              ))}
            </div>
            <InboxFocus
              key={focus.key}
              item={focus}
              onRespond={(accept) => answer(focus, accept)}
              onOpen={focus.open && (() => { onClose(); focus.open?.(); })}
            />
            {rest.length > 0 && (
              <section aria-label={ov.t('inbox.next')} className="m-sheet">
                <div className="flex min-h-touch items-center justify-between gap-3">
                  <h3 className="text-title font-bold">{ov.t('inbox.next')}</h3>
                  {groupable.length > 1 && (
                    <button type="button" onClick={() => onRespond(groupable.map((item) => ({ item, accept: true })))} className="min-h-touch text-body font-semibold text-[rgb(var(--color-accent))]">
                      {tTasks('inbox.acceptAll')}
                    </button>
                  )}
                </div>
                <ul>
                  {rest.map((item) => (
                    <InboxLine key={item.key} item={item} fresh={isFresh(item, seenAt)} onPick={() => pick(item.key)} onRespond={(accept) => answer(item, accept)} />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
};

export default InboxMobile;
