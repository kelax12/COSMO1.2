import { useMemo, useState } from 'react';
import type { OrgMember } from '@/modules/organizations';
import {
  isAbsenceOutdated, isValidPeriod, overlaps, useDeleteAbsence, useOrgAbsences, useSaveAbsence, type OrgAbsence, type Period,
} from '@/modules/org-absences';
import { DatePicker } from '@/components/ui/date-picker';
import { todayKeyInTz } from '@/lib/timezone';
import { toast } from '@/lib/toast';
import { useT } from '@/i18n/useT';
import AbsenceShell, { LoadFailed, PRIMARY_BUTTON, SECONDARY_BUTTON } from './AbsenceShell';
import PlannedAbsences from './PlannedAbsences';
import { usePeriodLabel } from './absence-labels';
import { useCoverData } from './use-cover-context';

export interface AbsenceDraft extends Period {
  /** L'absence modifiée, telle qu'enregistrée. */
  saved?: OrgAbsence;
}

interface AbsenceDialogProps {
  member: OrgMember;
  isMe: boolean;
  onCover: (draft: AbsenceDraft) => void;
  onClose: () => void;
}

const DateFields = ({ startDay, endDay, minStart, onStart, onEnd }: Period & {
  minStart?: string; onStart: (day: string) => void; onEnd: (day: string) => void;
}) => {
  const { t: ta } = useT('orgAdmin');
  return (
    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
      <div>
        <label htmlFor="absence-start" className="block text-xs font-semibold text-[rgb(var(--color-text-secondary))] mb-1">{ta('lot9Absences.from')}</label>
        <DatePicker id="absence-start" value={startDay} onChange={onStart} minDate={minStart} allowClear={false} popoverClassName="z-[10001]" className="min-h-11" />
      </div>
      <div>
        <label htmlFor="absence-end" className="block text-xs font-semibold text-[rgb(var(--color-text-secondary))] mb-1">{ta('lot9Absences.to')}</label>
        <DatePicker id="absence-end" value={endDay} onChange={onEnd} minDate={startDay || minStart} allowClear={false} popoverClassName="z-[10001]" className="min-h-11" />
      </div>
    </div>
  );
};

/** Les deux dates saisies, et ce qui empêche de les enregistrer. */
function useAbsenceDates(planned: OrgAbsence[]) {
  const [editing, setEditing] = useState<OrgAbsence>();
  const [startDay, setStart] = useState('');
  const [endDay, setEndDay] = useState('');
  const period = { startDay, endDay };
  const complete = !!startDay && !!endDay;
  const clash = complete && planned.some((a) => a.id !== editing?.id && overlaps(a, period));
  const problem = clash ? 'overlap' as const : complete && !isValidPeriod(period) ? 'tooLong' as const : null;

  return {
    editing, period, complete, problem, setEndDay,
    setStartDay: (day: string) => {
      setStart(day);
      if (!endDay || endDay < day) setEndDay(day);
    },
    edit: (a?: OrgAbsence) => {
      setEditing(a);
      setStart(a?.startDay ?? '');
      setEndDay(a?.endDay ?? '');
    },
  };
}

/** Les absences prévues d'une personne, et les deux dates d'une nouvelle. Jamais de motif. */
const AbsenceDialog = ({ member, isMe, onCover, onClose }: AbsenceDialogProps) => {
  const { t } = useT('org');
  const { t: ta } = useT('orgAdmin');
  const periodLabel = usePeriodLabel();
  const { data: absences = [] } = useOrgAbsences(member.orgId);
  const cover = useCoverData(member.orgId, member.userId);
  const save = useSaveAbsence(member.orgId);
  const remove = useDeleteAbsence();

  const today = todayKeyInTz();
  const planned = useMemo(
    () => absences.filter((a) => a.userId === member.userId && a.endDay >= today),
    [absences, member.userId, today],
  );
  const { editing, edit, period, setStartDay, setEndDay, complete, problem } = useAbsenceDates(planned);
  const busy = save.isPending || remove.isPending;

  const drop = (id: string) => remove.mutate(id, { onSuccess: () => { if (editing?.id === id) edit(); } });

  const submit = () => {
    // Un administrateur qui touche une demande en attente la traite en entier.
    const previous = editing?.coverRequestedAt && cover.isAdmin ? null : editing;
    if (cover.itemsFor(period, previous).length > 0) {
      onCover({ ...period, saved: editing });
      return;
    }
    save.mutate(
      {
        saved: editing, userId: member.userId, ...period, changes: [],
        requestCover: !!editing?.coverRequestedAt && !cover.isAdmin,
      },
      {
        onSuccess: () => { toast.success(ta('lot9Absences.saved')); onClose(); },
        onError: (error) => { if (isAbsenceOutdated(error)) edit(); },
      },
    );
  };

  return (
    <AbsenceShell
      title={isMe ? ta('lot9Absences.titleMe') : ta('lot9Absences.title', { name: member.displayName })}
      intro={ta('lot9Absences.intro')}
      busy={busy}
      onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={editing ? () => edit() : onClose} disabled={busy} className={SECONDARY_BUTTON}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy || !complete || !!problem || cover.isLoading || cover.failed}
            className={PRIMARY_BUTTON}
          >
            {save.isPending ? ta('lot9Absences.saving') : editing ? ta('lot9Absences.saveDates') : ta('lot9Absences.add')}
          </button>
        </>
      )}
    >
      {planned.length > 0 && (
        <PlannedAbsences absences={planned} busy={busy} onEdit={edit} onRemove={drop} />
      )}

      <section>
        {planned.length > 0 && (
          <h3 className="text-xs font-semibold text-[rgb(var(--color-text-secondary))] mb-1">
            {editing ? ta('lot9Absences.edit', { period: periodLabel(editing) }) : ta('lot9Absences.newOne')}
          </h3>
        )}
        <DateFields {...period} minStart={editing ? undefined : today} onStart={setStartDay} onEnd={setEndDay} />
        <p role="status" className="mt-2 text-sm text-[rgb(var(--color-danger-text))] empty:hidden">{problem && ta(`lot9Absences.${problem}`)}</p>
      </section>

      {cover.failed && <LoadFailed retry={cover.retry} />}
    </AbsenceShell>
  );
};

export default AbsenceDialog;
