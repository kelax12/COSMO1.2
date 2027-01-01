import type { ReactNode } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { HEALTH_DOT, HEALTHS } from '@/components/organization/health-state.helpers';
import { BOARD_COLUMNS } from '@/components/task-board/board.helpers';
import { STATUS_DOT } from '@/components/task-board/status-style';
import { useT } from '@/i18n/useT';
import { CellSeparator } from './primitives';
import { STATUS_EDITABLE } from './constants';
import { useIsBlocked } from './use-is-blocked';
import { useTaskState } from './useTaskState';

interface Choice<T extends string> {
  value: T;
  label: string;
  dot?: string;
}

const Dot = ({ className }: { className?: string }) =>
  (className ? <span className={`size-2 shrink-0 rounded-full ${className}`} aria-hidden="true" /> : null);

/** Une ligne de la fiche mobile : sa valeur ouvre un menu déroulant. */
function StateMenu<T extends string>({ label, choices, current, onPick }: {
  label: string;
  choices: Choice<T>[];
  current: T;
  onPick: (value: T) => void;
}): ReactNode {
  const selected = choices.find((choice) => choice.value === current);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" data-row="" className="flex min-h-11 w-full items-center justify-between gap-3 px-4 text-left active:bg-[rgb(var(--color-hover))]">
          <span className="text-body text-[rgb(var(--color-text-primary))]">{label}</span>
          <span className="flex min-w-0 items-center gap-2 text-body text-[rgb(var(--color-text-secondary))]">
            <Dot className={selected?.dot} />
            <span className="truncate">{selected?.label}</span>
            <ChevronsUpDown size={16} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="z-[80] min-w-52">
        <DropdownMenuRadioGroup value={current} onValueChange={(value) => onPick(value as T)}>
          {choices.map((choice) => (
            <DropdownMenuRadioItem key={choice.value} value={choice.value} className="min-h-touch gap-2.5 pl-3 text-body [&>span:first-child]:hidden">
              {/* La coche à droite dit le choix ; le rond de Radix, masqué, se lisait comme une couleur. */}
              <Dot className={choice.dot} />
              <span className="flex-1">{choice.label}</span>
              {choice.value === current && <Check size={18} strokeWidth={2.5} aria-hidden="true" className="text-[rgb(var(--color-accent))]" />}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Statut et santé sur téléphone. Enregistrés à chaque choix, comme `TaskStateFields` sur ordinateur. */
const TaskStateMenus = ({ taskId }: { taskId: string }) => {
  const { t } = useT('tasks');
  const state = useTaskState(taskId);
  const blocked = useIsBlocked(taskId);
  if (!state) return null;
  return (
    <>
      {!STATUS_EDITABLE && blocked && (
        <>
          <div data-row="" className="flex min-h-11 items-center justify-between gap-3 px-4 text-body">
            <span className="text-[rgb(var(--color-text-primary))]">{t('board.statusLabel')}</span>
            <span className="flex items-center gap-2 text-[rgb(var(--color-text-secondary))]"><Dot className={STATUS_DOT.blocked} />{t('board.columns.blocked')}</span>
          </div>
          <CellSeparator />
        </>
      )}
      {STATUS_EDITABLE && <><StateMenu
        label={t('board.statusLabel')}
        choices={BOARD_COLUMNS.map((status) => ({ value: status, label: t(`board.columns.${status}`), dot: STATUS_DOT[status] }))}
        current={state.status}
        onPick={state.setStatus}
      />
      <CellSeparator /></>}
      <StateMenu
        label={t('board.health.label')}
        choices={[
          ...HEALTHS.map((health) => ({ value: health as string, label: t(`board.health.${health}`), dot: HEALTH_DOT[health] })),
          { value: 'none', label: t('board.health.none') },
        ]}
        current={state.health ?? 'none'}
        onPick={(value) => state.setHealth(HEALTHS.find((health) => health === value) ?? null)}
      />
    </>
  );
};

export default TaskStateMenus;
