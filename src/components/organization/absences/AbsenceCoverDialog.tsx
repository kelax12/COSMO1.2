import { useMemo, useState } from 'react';
import {
  firstWorkDayAfter, initialChoices, isAbsenceOutdated, useSaveAbsence, type CoverChange, type CoverChoice, type CoverItem, type OrgAbsence, type Period,
} from '@/modules/org-absences';
import { toast } from '@/lib/toast';
import { useT } from '@/i18n/useT';
import AbsenceCoverRow from './AbsenceCoverRow';
import AbsenceShell, { LoadFailed, PRIMARY_BUTTON, SECONDARY_BUTTON } from './AbsenceShell';
import { usePeriodLabel } from './absence-labels';
import { useCoverData, type CoverData } from './use-cover-context';

interface AbsenceCoverDialogProps {
  orgId: string;
  userId: string;
  /** Les dates à enregistrer. */
  period: Period;
  /** L'absence déjà enregistrée : modification, ou demande qu'un administrateur traite. */
  saved?: OrgAbsence;
  onClose: () => void;
}

const LEAVE: CoverChoice = { type: 'leave' };

const toChange = (item: CoverItem, choice: CoverChoice, backOn: string): CoverChange[] => {
  if (choice.type === 'person') return [{ kind: item.kind, id: item.id, action: 'reassign', to: choice.userId }];
  if (choice.type === 'postpone' && item.kind === 'task') return [{ kind: 'task', id: item.id, action: 'postpone', day: backOn }];
  return [];
};

const CoverForm = ({ orgId, userId, period, saved, onClose, cover }: AbsenceCoverDialogProps & { cover: CoverData }) => {
  const { itemsFor, contextFor, canReassign } = cover;
  const { t } = useT('org');
  const { t: ta } = useT('orgAdmin');
  const periodLabel = usePeriodLabel();
  const save = useSaveAbsence(orgId);
  const pending = !!saved?.coverRequestedAt;
  // Un administrateur traite la demande en entier ; sinon, seuls les nouveaux éléments.
  const previous = pending && cover.isAdmin ? null : saved;
  const items = useMemo(() => itemsFor(period, previous), [itemsFor, period, previous]);
  const context = useMemo(() => contextFor(period.startDay), [contextFor, period.startDay]);
  const suggested = useMemo(() => initialChoices(items, context, canReassign), [items, context, canReassign]);
  // Les propositions vues à l'ouverture ne bougent plus : une relecture ne
  // change pas en silence ce que la personne s'apprête à valider.
  const [choices, setChoices] = useState(suggested);
  const choiceOf = (item: CoverItem): CoverChoice => choices[item.key] ?? suggested[item.key] ?? LEAVE;
  const requests = items.some((i) => choiceOf(i).type === 'request');

  const leaveAll = () => setChoices(Object.fromEntries(
    items.map((i) => [i.key, choiceOf(i).type === 'request' ? { type: 'request' } : LEAVE] as const),
  ));

  const submit = () => {
    const backOn = firstWorkDayAfter(period.endDay, cover.workDays);
    save.mutate(
      {
        saved, userId, startDay: period.startDay, endDay: period.endDay,
        changes: items.flatMap((i) => toChange(i, choiceOf(i), backOn)),
        requestCover: requests || (pending && !cover.isAdmin),
      },
      {
        onSuccess: () => {
          toast.success(ta(requests ? 'lot9Absences.savedRequest' : 'lot9Absences.saved'));
          onClose();
        },
        onError: (error) => { if (isAbsenceOutdated(error)) onClose(); },
      },
    );
  };

  const name = cover.members.find((m) => m.userId === userId)?.displayName ?? '';
  return (
    <AbsenceShell
      title={ta('lot9Absences.coverTitle')}
      intro={ta('lot9Absences.coverIntro', { name, period: periodLabel(period) })}
      wide
      busy={save.isPending}
      onClose={onClose}
      footer={(
        <>
          {items.length > 0 && (
            <button type="button" onClick={leaveAll} disabled={save.isPending} className={`${SECONDARY_BUTTON} sm:mr-auto`}>
              {ta('lot9Absences.nothing')}
            </button>
          )}
          <button type="button" onClick={onClose} disabled={save.isPending} className={SECONDARY_BUTTON}>{t('common.cancel')}</button>
          <button type="button" onClick={submit} disabled={save.isPending} className={PRIMARY_BUTTON}>
            {ta(save.isPending ? 'lot9Absences.saving' : 'lot9Absences.validate')}
          </button>
        </>
      )}
    >
      {items.length === 0 ? (
        <p className="py-6 text-sm text-center text-[rgb(var(--color-text-secondary))]">{ta('lot9Absences.coverEmpty')}</p>
      ) : (
        <ul className="divide-y divide-[rgb(var(--color-border))]">
          {items.map((item) => (
            <AbsenceCoverRow
              key={item.key}
              item={item}
              choice={choiceOf(item)}
              context={context}
              endDay={period.endDay}
              workDays={cover.workDays}
              onChoose={(choice) => setChoices((all) => ({ ...all, [item.key]: choice }))}
            />
          ))}
        </ul>
      )}
    </AbsenceShell>
  );
};

/** « Qui prend le relais ? » : rien n'est enregistré, absence comprise, avant « Valider ». */
const AbsenceCoverDialog = (props: AbsenceCoverDialogProps) => {
  const { t } = useT('org');
  const { t: ta } = useT('orgAdmin');
  const cover = useCoverData(props.orgId, props.userId);
  // Les propositions se figent au montage du formulaire : il attend les données.
  if (!cover.isLoading && !cover.failed) return <CoverForm {...props} cover={cover} />;
  return (
    <AbsenceShell
      title={ta('lot9Absences.coverTitle')}
      wide
      busy={false}
      onClose={props.onClose}
      footer={<button type="button" onClick={props.onClose} className={SECONDARY_BUTTON}>{t('common.cancel')}</button>}
    >
      {cover.failed ? (
        <LoadFailed retry={cover.retry} />
      ) : (
        <p role="status" className="py-6 text-sm text-center text-[rgb(var(--color-text-secondary))]">{ta('lot9Absences.loading')}</p>
      )}
    </AbsenceShell>
  );
};

export default AbsenceCoverDialog;
