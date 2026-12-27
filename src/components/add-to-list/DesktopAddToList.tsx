import React, { useEffect, useState } from 'react';
import { X, Plus, Pencil, Trash2, Check, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useLists,
  useAddTaskToList,
  useRemoveTaskFromList,
  useCreateList,
  useUpdateList,
  useDeleteListWithUndo,
} from '@/modules/lists';
import { useTasks } from '@/modules/tasks';
import { AddToListModalProps, resolveColor, InlineForm } from './shared';
import { useT } from '@/i18n/useT';
import { useModalA11y } from '@/hooks/use-modal-a11y';

// ════════════════════════════════════════════════════════════════════════
// Desktop : design du commit bcddf61 — modal centré, InlineForm,
// liste avec dot + hover edit/delete. Sans drag ni bottom-sheet.
// ════════════════════════════════════════════════════════════════════════

const DesktopAddToList: React.FC<AddToListModalProps> = ({ isOpen, onClose, taskId }) => {
  const { t, tp } = useT('tasks');
  const { t: tCommon } = useT('common');
  // C-40 — sans `isLoading`, l'ecran AFFIRME une absence qu'il ne connait pas
  // encore : le premier rendu arrive avant la reponse, et la valeur par defaut
  // `[]` est indistinguable d'un compte reellement vide.
  const { data: lists = [], isLoading: loadingLists } = useLists();
  const addTaskToListMutation      = useAddTaskToList();
  const removeTaskFromListMutation = useRemoveTaskFromList();
  const createListMutation         = useCreateList();
  const updateListMutation         = useUpdateList();
  const { deleteList }             = useDeleteListWithUndo();
  // Le compteur n'affiche que les tâches actives : ni terminées, ni
  // fantômes. `list.taskIds` peut contenir l'id d'une tâche supprimée
  // depuis — rien ne purge ce tableau à la suppression d'une tâche — donc
  // on ne compte que les ids qui désignent encore une tâche réelle et non
  // terminée, jamais "tout ce qui n'est pas explicitement complété".
  const { data: tasks = [] } = useTasks();
  const activeTaskIds = new Set(tasks.filter((t) => !t.completed).map((t) => t.id));
  const activeTaskCount = (list: { taskIds: string[] }) =>
    list.taskIds.filter((id) => activeTaskIds.has(id)).length;

  const [creating, setCreating]               = useState(false);
  const [editingId, setEditingId]             = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setCreating(false);
      setEditingId(null);
      setConfirmDeleteId(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editingId)         { setEditingId(null);        return; }
      if (creating)          { setCreating(false);         return; }
      if (confirmDeleteId)   { setConfirmDeleteId(null);   return; }
      onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, onClose, editingId, creating, confirmDeleteId]);

  const handleToggle = (listId: string) => {
    const list = lists.find((l) => l.id === listId);
    if (!list || list.type === 'smart') return;
    if (list.taskIds.includes(taskId)) {
      removeTaskFromListMutation.mutate({ taskId, listId });
    } else {
      addTaskToListMutation.mutate({ taskId, listId });
    }
  };

  const handleCreate = (name: string, color: string) => {
    createListMutation.mutate({ name, color, type: 'manual' });
    setCreating(false);
  };

  const handleSaveEdit = (name: string, color: string) => {
    if (!editingId) return;
    updateListMutation.mutate({ id: editingId, updates: { name, color } });
    setEditingId(null);
  };

  // C-41 — passait par `deleteListMutation.mutate(listId)` nu : aucun retour
  // possible, et le contenu de la liste etait perdu pour de bon. Le meme geste
  // sur `/tasks` proposait « Annuler » depuis toujours.
  const handleConfirmDelete = (listId: string) => {
    const list = lists.find((l) => l.id === listId);
    setConfirmDeleteId(null);
    if (editingId === listId) setEditingId(null);
    if (list) deleteList(list);
  };

  // C-53 — piege de focus, restitution du focus au declencheur, Echap et
  // semantique ARIA. Le nom accessible est celui que la surface portait deja.
  const { ref: modalA11yRef, dialogProps: modalA11yProps } = useModalA11y<HTMLDivElement>({
    open: isOpen,
    onClose: onClose,
    labelledBy: "add-to-list-title",
  });

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          onClick={onClose}
          ref={modalA11yRef}
          {...modalA11yProps}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', damping: 32, stiffness: 340, mass: 0.85 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl shadow-2xl flex flex-col max-h-[80vh] bg-[rgb(var(--color-surface))]"
          >
            {/* Header */}
            <div className="px-6 pt-6 pb-4 border-b border-[rgb(var(--color-border))] shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2
                    id="add-to-list-title"
                    className="text-lg font-semibold text-[rgb(var(--color-text-primary))]"
                  >
                    {t('addToList.title')}
                  </h2>
                  <p className="text-xs text-[rgb(var(--color-text-muted))] mt-0.5">
                    {lists.filter(l => l.type !== 'smart').length}{' '}
                    {lists.filter(l => l.type !== 'smart').length <= 1 ? t('addToList.manualList') : t('addToList.manualLists')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={tCommon('actions.close')}
                  className="min-w-9 min-h-9 flex items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div data-scroll-area className="flex-1 overflow-y-auto px-6 py-4 space-y-1">

              {/* Create button / form */}
              <AnimatePresence mode="wait">
                {creating ? (
                  <InlineForm
                    key="create-form"
                    onSave={handleCreate}
                    onCancel={() => setCreating(false)}
                    saveLabel={t('addToList.create')}
                  />
                ) : (
                  <motion.button
                    key="create-btn"
                    type="button"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.1 }}
                    onClick={() => { setCreating(true); setEditingId(null); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
                  >
                    <Plus size={16} className="shrink-0" />
                    {tCommon('actions.newList')}
                  </motion.button>
                )}
              </AnimatePresence>

              {/* Empty state */}
              {!loadingLists && lists.length === 0 && !creating && (
                <div className="py-8 text-center">
                  <p className="text-sm text-[rgb(var(--color-text-muted))]">
                    {t('addToList.empty')}
                  </p>
                </div>
              )}

              {/* List items */}
              {lists.length > 0 && (
                <div className="border-t border-[rgb(var(--color-border))] mt-2 divide-y divide-[rgb(var(--color-border))]">
                  {lists.map((list) => {
                    const isSelected = list.taskIds.includes(taskId);
                    const color      = resolveColor(list.color);
                    const isSmart    = list.type === 'smart';
                    const isEditing  = editingId === list.id;
                    const isDeleting = confirmDeleteId === list.id;

                    if (isEditing) {
                      return (
                        <div key={list.id} className="py-2">
                          <InlineForm
                            initialName={list.name}
                            initialColor={list.color}
                            onSave={handleSaveEdit}
                            onCancel={() => setEditingId(null)}
                            saveLabel="Enregistrer"
                          />
                        </div>
                      );
                    }

                    return (
                      <div
                        key={list.id}
                        className="group flex items-center gap-3 px-1 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                        onClick={() => handleToggle(list.id)}
                      >
                        {/* Colour dot */}
                        <div
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />

                        {/* Name + meta */}
                        <div className="flex-1 min-w-0 flex items-center gap-2">
                          <span className="text-sm font-medium text-[rgb(var(--color-text-primary))] truncate">
                            {list.name}
                          </span>
                          {isSmart && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0"
                              style={{ backgroundColor: `${color}20`, color }}
                            >
                              <Sparkles size={8} aria-hidden="true" />
                              {t('addToList.auto')}
                            </span>
                          )}
                          <span className="text-xs text-[rgb(var(--color-text-muted))] shrink-0">
                            {tp('team.count', activeTaskCount(list))}
                          </span>
                        </div>

                        {/* Right zone */}
                        <div className="flex items-center gap-0.5 shrink-0">
                          {isDeleting ? (
                            <>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(null); }}
                                className="h-7 px-2.5 rounded-md text-xs font-medium border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-primary))] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                {t('addToList.no')}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleConfirmDelete(list.id); }}
                                className="h-7 px-2.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors"
                              >
                                {tCommon('actions.delete')}
                              </button>
                            </>
                          ) : (
                            <>
                              <AnimatePresence>
                                {isSelected && !isSmart && (
                                  <motion.div
                                    initial={{ scale: 0 }}
                                    animate={{ scale: 1 }}
                                    exit={{ scale: 0 }}
                                    className="w-5 h-5 rounded-full flex items-center justify-center mr-1"
                                    style={{ backgroundColor: color }}
                                  >
                                    <Check size={11} className="text-white" strokeWidth={3} />
                                  </motion.div>
                                )}
                              </AnimatePresence>

                              {!isSmart && (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setEditingId(list.id); setConfirmDeleteId(null); setCreating(false); }}
                                  aria-label={t('addToList.editNamed', { name: list.name })}
                                  className="w-8 h-8 flex items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors opacity-0 group-hover:opacity-100"
                                >
                                  <Pencil size={13} />
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(list.id); }}
                                aria-label={t('addToList.deleteNamed', { name: list.name })}
                                className="w-8 h-8 flex items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors opacity-0 group-hover:opacity-100"
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 pt-3 pb-5 border-t border-[rgb(var(--color-border))] shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-10 rounded-lg bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-sm font-semibold text-[rgb(var(--color-accent-solid-foreground))] transition-colors"
              >
                {t('addToList.done')}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default DesktopAddToList;
