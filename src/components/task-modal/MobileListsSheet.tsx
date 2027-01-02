// Listes d'une tâche sur téléphone, en création comme en modification : les
// choix restent dans le brouillon de la fiche et partent avec « Créer » ou « Valider ».
import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { InlineForm } from '@/components/add-to-list/shared';
import type { useCreateList } from '@/modules/lists';
import { resolveListColor } from '@/pages/tasks/list-colors';
import { useT } from '@/i18n/useT';
import { MobileActionSheet } from './MobileActionSheet';

interface MobileListsSheetProps {
  open: boolean;
  onClose: () => void;
  lists: Array<{ id: string; name: string; color: string; type?: string }>;
  value: string[];
  onChange: (next: string[]) => void;
  createListMutation: ReturnType<typeof useCreateList>;
}

const ROW = 'flex min-h-[52px] w-full items-center gap-3 px-gutter text-left text-body active:bg-[rgb(var(--color-hover))]';

const MobileListsSheet = ({ open, onClose, lists, value, onChange, createListMutation }: MobileListsSheetProps) => {
  const { t } = useT('tasks');
  const [creating, setCreating] = useState(false);
  const close = () => { setCreating(false); onClose(); };
  const create = (name: string, color: string) => {
    createListMutation.mutate({ name, color }, { onSuccess: (list) => onChange([...value, list.id]) });
    setCreating(false);
  };
  return (
    <MobileActionSheet open={open} title={t('lists.sectionTitleShort')} onClose={close} scrollable>
      <div role="group" aria-label={t('lists.sectionTitleShort')}>
        {lists.filter((list) => list.type !== 'smart').map((list) => {
          const on = value.includes(list.id);
          return (
            <button key={list.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((id) => id !== list.id) : [...value, list.id])} className={`${ROW} text-[rgb(var(--color-text-primary))]`}>
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: resolveListColor(list.color) }} />
              <span className="min-w-0 flex-1 truncate">{list.name}</span>
              {on && <Check size={20} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent))]" />}
            </button>
          );
        })}
      </div>
      {creating ? (
        <InlineForm onSave={create} onCancel={() => setCreating(false)} />
      ) : (
        <button type="button" onClick={() => setCreating(true)} className={`${ROW} text-[rgb(var(--color-accent))]`}>
          <Plus size={18} aria-hidden="true" /> {t('lists.newList')}
        </button>
      )}
    </MobileActionSheet>
  );
};

export default MobileListsSheet;
