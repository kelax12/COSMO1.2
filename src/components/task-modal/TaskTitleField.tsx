import React from 'react';
import ToneTitleField from '@/components/mobile/ToneTitleField';
import { formatLate, isTaskOverdue } from '@/components/task-table/helpers';
import { useT } from '@/i18n/useT';

type Props = Pick<React.ComponentProps<typeof ToneTitleField>, 'value' | 'onChange' | 'inputRef' | 'boxRef' | 'shaking' | 'invalid'> & {
  isCreating: boolean;
  deadline?: string;
  completed: boolean;
};

/** Le nom d'une tâche dans sa fiche mobile. Une tâche existante dit son retard au-dessus. */
const TaskTitleField: React.FC<Props> = ({ isCreating, deadline, completed, ...field }) => {
  const { t } = useT('taskModal');
  return (
    <ToneTitleField
      {...field}
      placeholder={t('form.namePlaceholder')}
      label={t('form.namePlaceholder')}
      autoFocus={isCreating}
      caption={!isCreating && isTaskOverdue(deadline, completed) ? formatLate(deadline) : undefined}
    />
  );
};

export default TaskTitleField;
