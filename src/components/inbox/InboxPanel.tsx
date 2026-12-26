// ═══════════════════════════════════════════════════════════════════
// Pièces de la bulle de la boîte de réception : en-tête, onglets, liste des
// amis, état vide. Sans état propre : `InboxMenu` les pilote.
// ═══════════════════════════════════════════════════════════════════
import { ArrowLeft, Check, Trash2, Users, X } from 'lucide-react';
import TouchTarget from '@/components/mobile/TouchTarget';
import { useT } from '@/i18n/useT';
import type { Friend } from '@/modules/friends';
import type { InboxFeedItem, InboxTab } from './feed';

const ICON_BTN =
  'w-7 h-7 rounded-md flex items-center justify-center text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]';

interface InboxHeaderProps {
  managing: boolean;
  friendsCount: number;
  hasItems: boolean;
  onBack: () => void;
  onManage: () => void;
  onMarkAllRead: () => void;
  /** Croix, mobile seulement : la bulle d'ordinateur se ferme au clic à côté. */
  onClose: () => void;
}

export function InboxHeader({ managing, friendsCount, hasItems, onBack, onManage, onMarkAllRead, onClose }: InboxHeaderProps) {
  const ov = useT('overlays');
  const { t: tCommon } = useT('common');
  const { t: tTasks } = useT('tasks');
  const ruled = managing || !hasItems;
  return (
    <div className={`px-4 pt-3 flex items-center gap-2 ${ruled ? 'pb-3 border-b border-[rgb(var(--color-border))]' : 'pb-1'}`}>
      {managing ? (
        <>
          <button onClick={onBack} className={`-ml-1 ${ICON_BTN}`} aria-label={ov.t('inbox.backToInbox')}>
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
          <span className="font-semibold text-label sm:text-sm text-[rgb(var(--color-text-primary))]">{ov.t('inbox.myFriends')}</span>
          {friendsCount > 0 && (
            <span className="ml-auto text-caption sm:text-xs text-[rgb(var(--color-text-muted))] tabular-nums">{friendsCount}</span>
          )}
        </>
      ) : (
        <>
          <span className="font-semibold text-label sm:text-sm max-md:text-title max-md:font-bold whitespace-nowrap text-[rgb(var(--color-text-primary))]">{tTasks('inbox.label')}</span>
          <div className="ml-auto flex items-center gap-1">
            {hasItems && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="h-7 max-md:min-h-touch px-2 whitespace-nowrap rounded-md inline-flex items-center gap-1 text-caption sm:text-xs text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
              >
                <Check size={13} aria-hidden="true" />{ov.t('inbox.markAllRead')}
              </button>
            )}
            <button
              onClick={onManage}
              className={`max-md:hidden ${ICON_BTN}`}
              aria-label={ov.t('inbox.manageFriends')}
              title={ov.t('inbox.manageFriends')}
            >
              <Users size={15} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
      <TouchTarget onClick={onClose} aria-label={tCommon('actions.close')} className="-mr-2.5 md:hidden">
        <X size={22} aria-hidden="true" />
      </TouchTarget>
    </div>
  );
}

const TABS = ['all', 'friends', 'shares', 'org'] as const;

/** Un filtre par origine, compteur à côté ; un onglet vide n'est pas proposé. */
export function InboxTabs({ feed, tab, onChange }: { feed: InboxFeedItem[]; tab: InboxTab; onChange: (t: InboxTab) => void }) {
  const ov = useT('overlays');
  const { t: tTasks } = useT('tasks');
  const counts: Record<InboxTab, number> = { all: feed.length, friends: 0, shares: 0, org: 0 };
  for (const i of feed) counts[i.source] += 1;
  return (
    <div role="tablist" aria-label={tTasks('inbox.label')} className="px-4 flex shrink-0 gap-4 border-b border-[rgb(var(--color-border))] overflow-x-auto">
      {TABS.filter((t) => t === 'all' || counts[t] > 0).map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={tab === t}
          onClick={() => onChange(t)}
          className={`relative -mb-px py-2 max-md:min-h-touch inline-flex items-center gap-1.5 whitespace-nowrap text-label sm:text-sm border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))] rounded-t ${tab === t ? 'border-[rgb(var(--color-text-primary))] text-[rgb(var(--color-text-primary))] font-semibold' : 'border-transparent text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-text-primary))]'}`}
        >
          {ov.t(`inbox.tab.${t}`)}
          <span className="min-w-[1.25rem] px-1.5 rounded-full bg-[rgb(var(--color-hover))] text-caption font-medium text-[rgb(var(--color-text-secondary))] tabular-nums">{counts[t]}</span>
        </button>
      ))}
    </div>
  );
}

interface FriendsListProps {
  friends: Friend[];
  loading: boolean;
  removing: boolean;
  onRemove: (friend: { id: string; name: string }) => void;
}

export function InboxFriendsList({ friends, loading, removing, onRemove }: FriendsListProps) {
  const ov = useT('overlays');
  // C-40 : pendant le chargement, ne rien affirmer (ni liste, ni « aucun ami »).
  if (loading) return null;
  if (friends.length === 0) {
    return (
      <div className="px-4 py-9 text-center">
        <p className="text-label sm:text-sm font-medium text-[rgb(var(--color-text-secondary))]">{ov.t('inbox.noFriend')}</p>
        <p className="text-caption sm:text-xs text-[rgb(var(--color-text-muted))] mt-0.5">{ov.t('inbox.noFriendHint')}</p>
      </div>
    );
  }
  return (
    <div className="divide-y divide-[rgb(var(--color-border))]">
      {friends.map((friend) => (
        <div key={friend.id} className="flex items-center gap-3 px-4 py-2.5">
          <div className="flex-1 min-w-0">
            <p className="text-label sm:text-sm font-medium text-[rgb(var(--color-text-primary))] truncate">{friend.name}</p>
            <p className="text-caption sm:text-xs text-[rgb(var(--color-text-muted))] truncate">{friend.email}</p>
          </div>
          <button
            onClick={() => onRemove({ id: friend.id, name: friend.name })}
            disabled={removing}
            title={ov.t('inbox.removeFriendShort')}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))] hover:text-red-500 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 shrink-0"
            aria-label={ov.t('inbox.removeFriendAria', { name: friend.name })}
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function InboxEmpty() {
  const ov = useT('overlays');
  const { t: tTasks } = useT('tasks');
  return (
    <div className="px-6 py-12 text-center">
      <span className="mx-auto mb-3 w-11 h-11 rounded-full flex items-center justify-center bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
        <Check size={22} aria-hidden="true" />
      </span>
      <p className="text-label sm:text-sm font-semibold text-[rgb(var(--color-text-primary))]">{tTasks('inbox.allClear')}</p>
      <p className="text-caption sm:text-xs text-[rgb(var(--color-text-muted))] mt-1">{ov.t('inbox.allClearHint')}</p>
    </div>
  );
}
