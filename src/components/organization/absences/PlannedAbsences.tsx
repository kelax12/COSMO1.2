import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { OrgAbsence } from '@/modules/org-absences';
import { useT } from '@/i18n/useT';
import { usePeriodLabel } from './absence-labels';

interface PlannedAbsencesProps {
  absences: OrgAbsence[];
  busy: boolean;
  onEdit: (absence: OrgAbsence) => void;
  onRemove: (id: string) => void;
}

const ICON_BUTTON = 'min-w-11 min-h-11 flex items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))] hover:text-[rgb(var(--color-text-primary))]';

const PlannedAbsences = ({ absences, busy, onEdit, onRemove }: PlannedAbsencesProps) => {
  const { t: ta } = useT('orgAdmin');
  const periodLabel = usePeriodLabel();
  const [removing, setRemoving] = useState<string>();

  return (
    <section>
      <h3 className="text-xs font-semibold text-[rgb(var(--color-text-secondary))] mb-1">{ta('lot9Absences.planned')}</h3>
      <ul className="divide-y divide-[rgb(var(--color-border))] rounded-xl border border-[rgb(var(--color-border))]">
        {absences.map((a) => (
          <li key={a.id} className="pl-3 pr-1 py-1">
            <div className="flex items-center gap-1">
              <span className="flex-1 min-w-0 text-sm text-[rgb(var(--color-text-primary))] first-letter:uppercase">
                {periodLabel(a)}
                {a.coverRequestedAt && (
                  <span className="block text-xs text-[rgb(var(--color-text-secondary))]">{ta('lot9Absences.requested')}</span>
                )}
              </span>
              <button type="button" onClick={() => onEdit(a)} disabled={busy} aria-label={ta('lot9Absences.edit', { period: periodLabel(a) })} className={ICON_BUTTON}>
                <Pencil size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setRemoving(removing === a.id ? undefined : a.id)}
                disabled={busy}
                aria-expanded={removing === a.id}
                aria-label={ta('lot9Absences.delete', { period: periodLabel(a) })}
                className={ICON_BUTTON}
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </div>
            {removing === a.id && (
              <div className="pb-2 pr-2">
                <p className="text-sm text-[rgb(var(--color-text-secondary))]">{ta('lot9Absences.deleteText')}</p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRemove(a.id)}
                  className="mt-2 min-h-11 px-4 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50"
                >
                  {ta('lot9Absences.deleteConfirm')}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default PlannedAbsences;
