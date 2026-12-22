import type { ReactNode } from 'react';

/** Une ligne de « Plus de détails » : le nom à gauche, la valeur à droite, sans cadre. */
const TaskDetailRow = ({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) => {
  const Label = htmlFor ? 'label' : 'span';
  return (
    <div className="flex items-start gap-3">
      <Label {...(htmlFor ? { htmlFor } : {})} className="flex min-h-11 w-32 shrink-0 items-center text-label text-[rgb(var(--color-text-muted))] md:min-h-9">{label}</Label>
      <div className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-3 md:min-h-9">{children}</div>
    </div>
  );
};

export default TaskDetailRow;
