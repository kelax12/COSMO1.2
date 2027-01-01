import type { Task } from '@/modules/tasks';
import { useT } from '@/i18n/useT';
import { archiveAction } from './archive-action';

/** Rangée « Archiver » de la feuille d'actions ; absente quand le geste l'est. */
const ArchiveSheetRow = ({ task, onPress }: { task: Pick<Task, 'archivedAt'>; onPress?: () => void }) => {
  const { t } = useT('tasks');
  if (!onPress) return null;
  const { icon: Icon, labelKey } = archiveAction(task);
  return (
    <button
      type="button"
      onClick={onPress}
      className="flex min-h-[52px] w-full items-center gap-4 px-5 text-left text-[rgb(var(--color-text-secondary))] transition-opacity active:opacity-50"
    >
      <Icon size={20} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
      <span className="text-body text-[rgb(var(--color-text-primary))]">{t(labelKey)}</span>
    </button>
  );
};

export default ArchiveSheetRow;
