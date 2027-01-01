// Modifier, actions, supprimer : au bout de la cellule du nom, en vue tableau.
// Visibles sur la ligne survolée (`group/row`), au clavier, ou menu ouvert ;
// toujours visibles sans survol possible (tablette).
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Edit2, Trash2 } from 'lucide-react';
import HabitActionsMenu from '@/components/HabitActionsMenu';
import HabitModal from '@/components/HabitModal';
import { Button } from '@/components/ui/button';
import type { Habit } from '@/modules/habits';
import { useT } from '@/i18n/useT';
import { useHabitDeletion } from './use-habit-deletion';

const HabitRowActions = ({ habit }: { habit: Habit }) => {
  const { t } = useT('common');
  const [editOpen, setEditOpen] = useState(false);
  const { askDelete, dialog } = useHabitDeletion(habit);
  return (
    <>
      <div className="ml-auto hidden shrink-0 items-center opacity-0 group-hover/row:opacity-100 has-[:focus-visible]:opacity-100 has-[[aria-expanded=true]]:opacity-100 md:flex [@media(hover:none)]:opacity-100">
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setEditOpen(true)} aria-label={t('actions.edit')}>
          <Edit2 size={16} />
        </Button>
        <HabitActionsMenu habit={habit} />
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={askDelete} aria-label={t('actions.delete')}>
          <Trash2 size={16} />
        </Button>
      </div>
      {dialog}
      {/* Portail : la cellule est collante, celles des autres lignes passeraient par-dessus. */}
      {editOpen && createPortal(<HabitModal isOpen onClose={() => setEditOpen(false)} habit={habit} />, document.body)}
    </>
  );
};

export default HabitRowActions;
