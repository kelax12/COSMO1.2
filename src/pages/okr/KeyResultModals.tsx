import React from 'react';
import TaskModal from '@/components/TaskModal';
import EventModal from '@/components/EventModal';
import { useCreateEvent } from '@/modules/events';
import type { KeyResult } from '@/modules/okrs';
import type { Objective } from './okr-page-logic';

interface Props {
  selection: { kr: KeyResult; obj: Objective } | null;
  showTask: boolean;
  onCloseTask: () => void;
  showEvent: boolean;
  onCloseEvent: () => void;
}

/** Un résultat clé envoyé dans la to-do ou dans l'agenda, formulaire prérempli. */
const KeyResultModals: React.FC<Props> = ({ selection, showTask, onCloseTask, showEvent, onCloseEvent }) => {
  const createEventMutation = useCreateEvent();
  return (
    <>
      <TaskModal
        isOpen={showTask}
        onClose={onCloseTask}
        isCreating={true}
        initialData={selection ? {
          name: selection.kr.title,
          estimatedTime: selection.kr.estimatedTime,
          category: selection.obj.category,
          krId: selection.kr.id,
          isFromOKR: true,
        } : undefined}
      />
      {selection && showEvent && (
        <EventModal
          mode="add"
          isOpen={showEvent}
          onClose={onCloseEvent}
          task={{
            id: selection.kr.id,
            name: selection.kr.title,
            completed: selection.kr.completed,
            priority: 0,
            category: selection.obj.category,
            estimatedTime: selection.kr.estimatedTime,
            deadline: selection.obj.endDate,
            bookmarked: false,
            createdAt: '',
          }}
          onAddEvent={(event) => {
            createEventMutation.mutate(event);
            onCloseEvent();
          }}
        />
      )}
    </>
  );
};

export default KeyResultModals;
