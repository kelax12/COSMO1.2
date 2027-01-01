import { Archive, ArchiveRestore } from 'lucide-react';
import type { Task } from '@/modules/tasks';

/** « Archiver » ou « Désarchiver », selon l'état de la tâche. */
export const archiveAction = (task: Pick<Task, 'archivedAt'>) => task.archivedAt
  ? { icon: ArchiveRestore, labelKey: 'rowMenu.unarchive' as const }
  : { icon: Archive, labelKey: 'rowMenu.archive' as const };

/** Le geste, ou rien sur une tâche reçue : elle appartient à son propriétaire, lui seul l'archive. */
export const archiveHandler = (task: Task, onArchive?: (task: Task) => void) =>
  onArchive && !task.sharedBy ? () => onArchive(task) : undefined;
