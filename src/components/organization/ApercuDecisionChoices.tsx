// Les choix qui se déplient SOUS une ligne de « À décider » : une personne, une
// date, une réponse. Rien ne recouvre la liste.
import { useState } from 'react';
import { Search, Send } from 'lucide-react';
import { useAddTeamTaskComment } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import { DateCalendarPanel } from '@/components/ui/date-picker';
import { useT } from '@/i18n/useT';
import MemberAvatar from './MemberAvatar';
import { MEMBER_SEARCH_THRESHOLD, filterMembersByQuery } from './member-search.helpers';
import { localDay } from './my-work.helpers';

const FIELD = 'w-full min-h-11 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-sm text-[rgb(var(--color-text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))]';

export const PersonChoices = ({ people, label, onPick }: {
  people: OrgMember[]; label: string; onPick: (member: OrgMember) => void;
}) => {
  const { t } = useT('org');
  const [query, setQuery] = useState('');
  const searchable = people.length > MEMBER_SEARCH_THRESHOLD;
  const shown = (searchable ? filterMembersByQuery(people, query) : people).slice(0, 12);
  return (
    <div role="group" aria-label={label} className="space-y-2">
      {searchable && (
        <label className="relative block max-w-sm">
          <span className="sr-only">{t('assign.memberSearch')}</span>
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[rgb(var(--color-text-muted))]" aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('assign.memberSearch')} className={`${FIELD} pl-9 pr-3`} />
        </label>
      )}
      {shown.length === 0 ? (
        <p className="text-xs text-[rgb(var(--color-text-muted))]">{t('assign.noMemberMatch')}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {shown.map((m) => (
            <li key={m.userId}>
              <button
                type="button"
                onClick={() => onPick(m)}
                className="min-h-11 inline-flex items-center gap-2 pl-2 pr-3 rounded-lg border border-[rgb(var(--color-border))] text-sm text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]"
              >
                <MemberAvatar avatar={m.avatar} name={m.displayName} size={24} />
                {m.displayName}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** Reporter : à partir de demain, jamais vers hier. */
export const DateChoices = ({ value, onPick }: { value?: string; onPick: (day: string) => void }) => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return (
    <div className="w-full max-w-[22rem] rounded-xl border border-[rgb(var(--color-border))]">
      <DateCalendarPanel value={value} onSelect={(day) => { if (day) onPick(day); }} allowClear={false} minDate={localDay(tomorrow)} />
    </div>
  );
};

export const ReplyBox = ({ taskId, authorId, name, onSent }: {
  taskId: string; authorId: string | null; name: string; onSent: () => void;
}) => {
  const { t } = useT('orgAdmin');
  const addComment = useAddTeamTaskComment(taskId);
  const [draft, setDraft] = useState('');
  const send = () => {
    const body = draft.trim();
    if (!body || addComment.isPending) return;
    addComment.mutate({ body, mentions: authorId ? [authorId] : [] }, { onSuccess: onSent });
  };
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <label className="flex-1 min-w-0">
        <span className="sr-only">{t('apercu.widgets.n.replyTo', { name })}</span>
        <input type="text" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('apercu.widgets.n.replyTo', { name })} className={`${FIELD} px-3`} />
      </label>
      <button
        type="submit"
        disabled={addComment.isPending || !draft.trim()}
        aria-label={t('apercu.widgets.n.send')}
        className="shrink-0 w-11 h-11 rounded-lg bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] flex items-center justify-center disabled:opacity-50"
      >
        <Send size={16} aria-hidden="true" />
      </button>
    </form>
  );
};
