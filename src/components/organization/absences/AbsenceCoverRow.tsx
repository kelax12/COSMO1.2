import { useId, useState, type ReactNode } from 'react';
import { CalendarClock, Check, ChevronDown, Minus, Send, UserSearch } from 'lucide-react';
import { isMemberActive, type OrgMember } from '@/modules/organizations';
import { firstWorkDayAfter, rankReplacements, seesProject, type CoverChoice, type CoverItem, type ReplacementContext } from '@/modules/org-absences';
import MemberAvatar from '../MemberAvatar';
import MemberPickList from '../MemberPickList';
import { useT } from '@/i18n/useT';
import { dayLabel } from './day-label';

interface AbsenceCoverRowProps {
  item: CoverItem;
  choice: CoverChoice;
  context: ReplacementContext;
  endDay: string;
  workDays: number[];
  onChoose: (choice: CoverChoice) => void;
}

/** Candidats montrés d'emblée ; les autres passent par « Une autre personne ». */
const SHORT_LIST = 3;

const OptionIcon = ({ icon: Icon }: { icon: typeof Minus }) => (
  <span className="w-7 h-7 shrink-0 rounded-full border border-[rgb(var(--color-border))] flex items-center justify-center text-[rgb(var(--color-text-secondary))]">
    <Icon size={14} aria-hidden="true" />
  </span>
);

const Avatar = ({ member }: { member?: OrgMember }) => (
  <MemberAvatar avatar={member?.avatar} name={member?.displayName ?? ''} size={28} />
);

const CoverOption = ({ selected, icon, label, hint, onClick }: {
  selected: boolean; icon: ReactNode; label: string; hint?: string; onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={selected}
    className="w-full min-h-11 flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-left hover:bg-[rgb(var(--color-hover))]"
  >
    {icon}
    <span className="flex-1 min-w-0">
      <span className="block text-sm text-[rgb(var(--color-text-primary))]">{label}</span>
      {hint && <span className="block text-xs text-[rgb(var(--color-text-secondary))]">{hint}</span>}
    </span>
    {selected && <Check size={16} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent))]" />}
  </button>
);

/** Les choix, dépliés sous la ligne. */
const CoverOptions = ({ item, choice, chosen, context, postponeLabel, onChoose }: {
  item: CoverItem; choice: CoverChoice; chosen?: OrgMember; context: ReplacementContext;
  postponeLabel: string; onChoose: (choice: CoverChoice) => void;
}) => {
  const { t } = useT('orgAdmin');
  const [searching, setSearching] = useState(false);
  const short = rankReplacements(item, context).slice(0, SHORT_LIST);
  if (chosen && !short.some((m) => m.userId === chosen.userId)) short.unshift(chosen);
  const anyone = context.members.filter((m) => m.userId !== context.absentId && isMemberActive(m)
    && !item.others.includes(m.userId) && (item.kind === 'project' || context.canAssign(m.userId))
    && seesProject(context, m, item.projectId));

  return (
    <>
      {short.map((m) => (
        <CoverOption
          key={m.userId}
          selected={chosen?.userId === m.userId}
          icon={<Avatar member={m} />}
          label={m.displayName}
          hint={t('lot9Absences.openTasks', { count: context.openCounts.get(m.userId) ?? 0 })}
          onClick={() => onChoose({ type: 'person', userId: m.userId })}
        />
      ))}
      <button
        type="button"
        onClick={() => setSearching(!searching)}
        aria-expanded={searching}
        className="w-full min-h-11 flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-left text-sm text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]"
      >
        <OptionIcon icon={UserSearch} />
        <span className="flex-1">{t('lot9Absences.other')}</span>
      </button>
      {searching && (
        <div className="mx-1 mb-1 max-h-64 overflow-y-auto rounded-lg border border-[rgb(var(--color-border))]">
          <MemberPickList
            members={anyone}
            value={chosen ? [chosen.userId] : []}
            onChange={(next) => {
              const picked = next.find((id) => id !== chosen?.userId);
              if (picked) onChoose({ type: 'person', userId: picked });
            }}
            label={t('lot9Absences.other')}
          />
        </div>
      )}
      {item.kind === 'task' && (
        <CoverOption selected={choice.type === 'postpone'} icon={<OptionIcon icon={CalendarClock} />} label={postponeLabel} onClick={() => onChoose({ type: 'postpone' })} />
      )}
      <CoverOption selected={choice.type === 'leave'} icon={<OptionIcon icon={Minus} />} label={t('lot9Absences.leave')} onClick={() => onChoose({ type: 'leave' })} />
    </>
  );
};

const metaKey = (item: CoverItem) => {
  if (item.kind === 'project') return 'lot9Absences.projectDue';
  return item.overdue ? 'lot9Absences.overdue' : 'lot9Absences.due';
};

/** Une tâche ou un projet : son nom, qui le reprend, et les choix sous la ligne au clic. */
const AbsenceCoverRow = ({ item, choice, context, endDay, workDays, onChoose }: AbsenceCoverRowProps) => {
  const { t } = useT('orgAdmin');
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const person = (id: string) => context.members.find((m) => m.userId === id);
  const chosen = choice.type === 'person' ? person(choice.userId) : undefined;
  const postponeLabel = t('lot9Absences.postpone', { day: dayLabel(firstWorkDayAfter(endDay, workDays), { weekday: 'long' }) });
  const others = item.others.map((id) => person(id)?.displayName).filter((n) => !!n).join(', ');

  const current = {
    person: <><Avatar member={chosen} /><span className="truncate">{chosen?.displayName}</span></>,
    postpone: <><OptionIcon icon={CalendarClock} /><span>{postponeLabel}</span></>,
    leave: <><OptionIcon icon={Minus} /><span>{t('lot9Absences.leave')}</span></>,
    request: <><OptionIcon icon={Send} /><span>{t('lot9Absences.request')}</span></>,
  }[choice.type];

  return (
    <li className="py-2">
      <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-[rgb(var(--color-text-primary))] break-words">{item.name}</p>
          <p className={`text-xs ${item.overdue ? 'text-[rgb(var(--color-danger-text))]' : 'text-[rgb(var(--color-text-secondary))]'}`}>
            {t(metaKey(item), { day: dayLabel(item.day) })}
          </p>
          {others && <p className="text-xs text-[rgb(var(--color-text-secondary))]">{t('lot9Absences.shared', { names: others })}</p>}
        </div>
        {choice.type === 'request' ? (
          <span className="min-h-11 flex items-center gap-2 text-sm text-[rgb(var(--color-text-secondary))] sm:w-56">{current}</span>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            className="min-h-11 sm:w-56 min-w-0 flex items-center gap-2 px-2 py-1 rounded-xl text-sm text-left text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]"
          >
            <span className="sr-only">{t('lot9Absences.choiceFor', { name: item.name })}</span>
            <span className="flex-1 min-w-0 flex items-center gap-2">{current}</span>
            <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-[rgb(var(--color-text-muted))] transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {open && (
        <div id={panelId} role="group" aria-label={t('lot9Absences.choiceFor', { name: item.name })} className="mt-1 p-1 rounded-xl border border-[rgb(var(--color-border))]">
          <CoverOptions
            item={item}
            choice={choice}
            chosen={chosen}
            context={context}
            postponeLabel={postponeLabel}
            onChoose={(next) => { onChoose(next); setOpen(false); }}
          />
        </div>
      )}
    </li>
  );
};

export default AbsenceCoverRow;
