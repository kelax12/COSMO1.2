// Statut et santé d'une tâche : deux lignes qui se déplient.
import TaskProperty, { TaskChoices } from '@/components/organization/TaskProperty';
import { HEALTH_DOT, HEALTHS } from '@/components/organization/health-state.helpers';
import { BOARD_COLUMNS } from '@/components/task-board/board.helpers';
import { STATUS_DOT } from '@/components/task-board/status-style';
import type { TaskHealth, TaskStatus } from '@/modules/tasks';
import { STATUS_EDITABLE } from './constants';
import { useT } from '@/i18n/useT';

interface CreateTaskStateRowsProps {
  status: TaskStatus;
  health: TaskHealth | null;
  /** Une dépendance la bloque : dit en lecture seule quand le statut ne s'édite pas. */
  blocked?: boolean;
  onStatus: (v: TaskStatus) => void;
  onHealth: (v: TaskHealth | null) => void;
  openRow: string | null;
  setOpenRow: (v: string | null) => void;
}

const CreateTaskStateRows = ({ status, health, blocked = false, onStatus, onHealth, openRow, setOpenRow }: CreateTaskStateRowsProps) => {
  const { t } = useT('tasks');
  const row = (id: string) => ({ open: openRow === id, onToggle: () => setOpenRow(openRow === id ? null : id) });
  return (
    <div>
      {!STATUS_EDITABLE && blocked && (
        <TaskProperty {...row('status')} readOnly label={t('board.statusLabel')} value={t('board.columns.blocked')}>{() => null}</TaskProperty>
      )}
      {STATUS_EDITABLE && <TaskProperty {...row('status')} label={t('board.statusLabel')} value={t(`board.columns.${status}`)}>
        {(close) => (
          <TaskChoices
            label={t('board.statusLabel')}
            choices={BOARD_COLUMNS.map((s) => ({ value: s, label: t(`board.columns.${s}`), dot: STATUS_DOT[s] }))}
            current={status}
            onPick={(s) => { onStatus(s); close(); }}
          />
        )}
      </TaskProperty>}
      <TaskProperty {...row('health')} label={t('board.health.label')} value={health ? (
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${HEALTH_DOT[health]}`} />
          {t(`board.health.${health}`)}
        </span>
      ) : t('board.health.none')}>
        {(close) => (
          <TaskChoices
            label={t('board.health.label')}
            choices={[...HEALTHS.map((h) => ({ value: h as string, label: t(`board.health.${h}`), dot: HEALTH_DOT[h] })), { value: 'none', label: t('board.health.none'), dot: undefined }]}
            current={health ?? 'none'}
            onPick={(h) => { onHealth(h === 'none' ? null : (h as TaskHealth)); close(); }}
          />
        )}
      </TaskProperty>
    </div>
  );
};

export default CreateTaskStateRows;
