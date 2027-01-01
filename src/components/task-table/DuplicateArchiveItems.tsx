import { Copy } from 'lucide-react';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import type { Task } from '@/modules/tasks';
import { useT } from '@/i18n/useT';
import { archiveAction, archiveHandler } from './archive-action';

/** « Dupliquer » puis « Archiver » (ou « Désarchiver »), dans le menu d'une ligne. */
const DuplicateArchiveItems = ({ task, onDuplicate, onArchive }: {
  task: Task;
  onDuplicate: (id: string) => void;
  onArchive?: (task: Task) => void;
}) => {
  const { t } = useT('tasks');
  const { icon: Icon, labelKey } = archiveAction(task);
  const archive = archiveHandler(task, onArchive);
  return (
    <>
      <DropdownMenuItem onClick={() => onDuplicate(task.id)}>
        <Copy aria-hidden="true" /> {t('rowMenu.duplicate')}
      </DropdownMenuItem>
      {archive && (
        <DropdownMenuItem onClick={archive}>
          <Icon aria-hidden="true" /> {t(labelKey)}
        </DropdownMenuItem>
      )}
    </>
  );
};

export default DuplicateArchiveItems;
