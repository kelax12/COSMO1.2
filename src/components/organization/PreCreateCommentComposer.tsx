import { useT } from '@/i18n/useT';

/** Premier commentaire d'une tâche en création : un brouillon, publié avec elle par « Créer ». */
const PreCreateCommentComposer = ({ value, onChange }: { value: string; onChange: (body: string) => void }) => {
  const { t } = useT('org');
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-[rgb(var(--color-text-primary))]">{t('popups.task.commentsTitle')}</h3>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        maxLength={2000}
        placeholder={t('comments.placeholder')}
        aria-label={t('comments.placeholder')}
        className="w-full resize-none rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2 text-sm text-[rgb(var(--color-text-primary))] focus:border-[rgb(var(--color-accent))] focus:outline-none"
      />
    </div>
  );
};

export default PreCreateCommentComposer;
