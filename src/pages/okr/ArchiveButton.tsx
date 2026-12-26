import React from 'react';
import { Archive, ArchiveRestore } from 'lucide-react';
import { useT } from '@/i18n/useT';
import { canArchive, type Objective } from './okr-page-logic';
import { useArchiveOkr } from './useArchiveOkr';

interface Props {
  objective: Objective;
  /** Montre aussi « Désarchiver » sur un objectif archivé. */
  restorable?: boolean;
  className?: string;
}

/** « Archiver », quand tout est atteint ou que la date de fin est passée ; sinon rien. */
const ArchiveButton: React.FC<Props> = ({ objective, restorable = false, className = '' }) => {
  const { t } = useT('okr');
  const archive = useArchiveOkr();
  const archived = objective.completed;
  if (archived ? !restorable : !canArchive(objective)) return null;
  const Icon = archived ? ArchiveRestore : Archive;
  const label = t(archived ? 'archive.restore' : 'archive.action');
  return (
    <button
      type="button"
      onClick={() => void archive(objective.id, !archived)}
      aria-label={`${label} : ${objective.title}`}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 text-sm font-medium text-[rgb(var(--color-text-primary))] transition-colors hover:bg-[rgb(var(--color-hover))] ${className}`}
    >
      <Icon size={15} aria-hidden="true" />
      {label}
    </button>
  );
};

export default ArchiveButton;
