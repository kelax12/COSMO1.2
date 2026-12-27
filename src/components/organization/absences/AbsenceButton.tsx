import { useState } from 'react';
import { CalendarOff } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useOrgMembers, type OrgMember } from '@/modules/organizations';
import { useAbsenceCoverRequests } from '@/modules/org-absences';
import { useT } from '@/i18n/useT';
import AbsenceCoverDialog from './AbsenceCoverDialog';
import AbsenceDialog, { type AbsenceDraft } from './AbsenceDialog';

const BUTTON = 'flex items-center gap-2 px-3 min-h-11 sm:min-h-9 rounded-lg text-sm font-medium border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] shrink-0';

/** Déclarer, modifier ou couvrir une absence : la personne elle-même, ou un administrateur. */
const AbsenceButton = ({ member }: { member: OrgMember }) => {
  const { t } = useT('orgAdmin');
  const { user } = useAuth();
  const { data: members } = useOrgMembers(member.orgId);
  const requests = useAbsenceCoverRequests(member.orgId);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<AbsenceDraft>();

  const isMe = member.userId === user?.id;
  const isAdmin = members?.find((m) => m.userId === user?.id)?.role === 'admin';
  if (!isMe && !isAdmin) return null;
  const request = isAdmin ? requests.find((a) => a.userId === member.userId) : undefined;

  return (
    <>
      {request && (
        <button type="button" onClick={() => setDraft({ startDay: request.startDay, endDay: request.endDay, saved: request })} className={BUTTON}>
          {t('lot9Absences.chooseCover')}
        </button>
      )}
      <button type="button" onClick={() => setOpen(true)} data-guide-id="absence-open" className={BUTTON}>
        <CalendarOff size={16} aria-hidden="true" /> {t('lot9Absences.button')}
      </button>
      {open && (
        <AbsenceDialog
          member={member}
          isMe={isMe}
          onCover={(next) => { setOpen(false); setDraft(next); }}
          onClose={() => setOpen(false)}
        />
      )}
      {draft && (
        <AbsenceCoverDialog
          orgId={member.orgId}
          userId={member.userId}
          period={draft}
          saved={draft.saved}
          onClose={() => setDraft(undefined)}
        />
      )}
    </>
  );
};

export default AbsenceButton;
