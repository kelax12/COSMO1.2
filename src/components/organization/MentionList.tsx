import type { OrgMember } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import MemberAvatar from './MemberAvatar';

/** Membres proposés après « @ ». Le parent est `relative` : la liste s'ouvre au-dessus du champ. */
const MentionList = ({ candidates, onPick }: { candidates: OrgMember[]; onPick: (m: OrgMember) => void }) => {
  const { t } = useT('org');
  if (candidates.length === 0) return null;
  return (
    <ul
      className="absolute bottom-full mb-1 left-0 right-0 rounded-xl border shadow-lg overflow-hidden z-10"
      style={{ borderColor: 'rgb(var(--color-border))', backgroundColor: 'rgb(var(--color-surface))' }}
      role="listbox"
      aria-label={t('comments.mentionAria')}
    >
      {candidates.map((m) => (
        <li key={m.userId}>
          <button
            type="button"
            role="option"
            aria-selected="false"
            onClick={() => onPick(m)}
            className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[rgb(var(--color-hover))] transition-colors"
          >
            <MemberAvatar avatar={m.avatar} name={m.displayName} size={20} />
            <span className="text-sm" style={{ color: 'rgb(var(--color-text-primary))' }}>{m.displayName}</span>
          </button>
        </li>
      ))}
    </ul>
  );
};

export default MentionList;
