import type { OrgMember } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import MentionList from './MentionList';
import { useMention } from './use-mention';

interface PreCreateCommentComposerProps {
  value: string;
  onChange: (body: string) => void;
  members: OrgMember[];
  currentUserId?: string;
}

/** Premier commentaire d'une tâche en création : un brouillon, publié avec elle par « Créer ». */
const PreCreateCommentComposer = ({ value, onChange, members, currentUserId }: PreCreateCommentComposerProps) => {
  const { t } = useT('org');
  const mention = useMention({ value, onChange, members, currentUserId });
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-[rgb(var(--color-text-primary))]">{t('popups.task.commentsTitle')}</h3>
      <div className="relative">
        <MentionList candidates={mention.candidates} onPick={mention.pick} />
        <textarea
          ref={mention.inputRef}
          value={value}
          onChange={(e) => mention.change(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder={t('comments.placeholder')}
          aria-label={t('comments.placeholder')}
          className="w-full resize-none rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2 text-sm text-[rgb(var(--color-text-primary))] focus:border-[rgb(var(--color-accent))] focus:outline-none"
        />
      </div>
    </div>
  );
};

export default PreCreateCommentComposer;
