// Statut et santé d'une tâche en création : deux lignes qui se déplient.
import TaskProperty, { TaskChoices } from '@/components/organization/TaskProperty';
import { HEALTH_DOT, HEALTHS } from '@/components/organization/health-state.helpers';
import { BOARD_COLUMNS } from '@/components/task-board/board.helpers';
import { STATUS_DOT } from '@/components/task-board/status-style';
import type { TaskHealth, TaskStatus } from '@/modules/tasks';
import { useT } from '@/i18n/useT';

interface CreateTaskStateRowsProps {
  status: TaskStatus;
  health: TaskHealth | null;
  onStatus: (v: TaskStatus) => void;
  onHealth: (v: TaskHealth | null) => void;
  openRow: string | null;
  setOpenRow: (v: string | null) => void;
}

const CreateTaskStateRows = ({ status, health, onStatus, onHealth, openRow, setOpenRow }: CreateTaskStateRowsProps) => {
  const { t } = useT('tasks');
  const row = (id: string) => ({ open: openRow === id, onToggle: () => setOpenRow(openRow === id ? null : id) });
  return (
    <div>
      <TaskProperty {...row('status')} label={t('board.statusLabel')} value={t(`board.columns.${status}`)}>
        {(close) => (
          <TaskChoices
            label={t('board.statusLabel')}
            choices={BOARD_COLUMNS.map((s) => ({ value: s, label: t(`board.columns.${s}`), dot: STATUS_DOT[s] }))}
            current={status}
            onPick={(s) => { onStatus(s); close(); }}
          />
        )}
      </TaskProperty>
      <TaskProperty {...row('health')} label={t('board.health.label')} value={health ? t(`board.health.${health}`) : t('board.health.none')}>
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
