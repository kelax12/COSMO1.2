// Création d'une tâche perso sur grand écran, au style de la fiche d'équipe :
// à gauche ce qu'on écrit, à droite ce qui règle, le rare dans « Plus de détails ».
// La modification garde ses onglets (`TaskModalDesktopBody`).
import { Suspense, useState } from 'react';
import { AlertCircle, Bookmark, ChevronRight, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DateCalendarPanel } from '@/components/ui/date-picker';
import TaskProperty, { TaskChoices } from '@/components/organization/TaskProperty';
import { SHEET_GRID, SHEET_SIDE, SheetDescriptionField, SheetTitleField } from '@/components/sheet-fields';
import { formatDate } from '@/i18n/format';
import { deadlineLocalDate } from '@/lib/deadline';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useT } from '@/i18n/useT';
import CategoryProperty from '@/components/category/CategoryProperty';
import ColorSettingsModal from '@/components/ColorSettingsModal';
import { DraftBlockedBy, DraftSubtasks } from './CreateTaskDraftFields';
import { CreateStateFields } from './CreateTaskPendingFields';
import { DurationField } from './DesktopDetailsFields';
import type { DesktopBodyProps } from './TaskModalDesktopBody';

const DesktopCollaboratorsStep = lazyWithRetry(() => import('./DesktopCollaboratorsStep'));

const PRIORITIES = [1, 2, 3, 4, 5] as const;
const RECURRENCES = ['none', 'daily', 'weekly', 'monthly'] as const;
const RECURRENCE_KEYS = {
  none: 'fields.recurrenceNone', daily: 'fields.recurrenceDaily', weekly: 'fields.recurrenceWeekly', monthly: 'fields.recurrenceMonthly',
} as const;

type CreateTaskSheetProps = DesktopBodyProps & {
  /** La ligne dépliée, tenue par la fenêtre : Échap la referme avant tout. */
  openRow: string | null;
  setOpenRow: (v: string | null) => void;
};

/** Échéance, priorité, catégorie, durée, répétition, favori. */
function CreateTaskProperties(p: CreateTaskSheetProps) {
  const { t } = useT('taskModal');
  const { formData, handleInputChange, openRow, setOpenRow } = p;
  const row = (id: string) => ({ open: openRow === id, onToggle: () => setOpenRow(openRow === id ? null : id) });
  const empty = <span className="font-normal text-[rgb(var(--color-text-muted))]">{t('fields.choose')}</span>;
  const date = formData.deadline ? deadlineLocalDate(formData.deadline) : null;
  const [addingCategory, setAddingCategory] = useState(false);
  const priorityLabel = (n: (typeof PRIORITIES)[number]) => t(`fields.priority${n}`);

  return (
    <div className="md:space-y-2">
      <TaskProperty {...row('deadline')} popup guideId="perso-task-form-deadline" label={t('fields.deadline')} value={date ? formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' }) : empty}>
        {(close) => (
          <div className="[&_[data-slot=calendar]]:bg-transparent">
            <DateCalendarPanel value={formData.deadline} onSelect={(day) => { handleInputChange('deadline', day); close(); }} />
          </div>
        )}
      </TaskProperty>

      {formData.deadline && (
        <TaskProperty {...row('recurrence')} label={t('fields.recurrence')} value={t(RECURRENCE_KEYS[formData.recurrence])}>
          {(close) => (
            <TaskChoices
              label={t('fields.recurrence')}
              choices={RECURRENCES.map((r) => ({ value: r, label: t(RECURRENCE_KEYS[r]) }))}
              current={formData.recurrence}
              onPick={(r) => { handleInputChange('recurrence', r); close(); }}
            />
          )}
        </TaskProperty>
      )}

      <TaskProperty {...row('priority')} guideId="perso-task-form-priority" label={t('fields.priority')} value={formData.priority ? priorityLabel(formData.priority as 1) : empty}>
        {(close) => (
          <TaskChoices
            label={t('fields.priority')}
            choices={PRIORITIES.map((n) => ({ value: n as number, label: priorityLabel(n) }))}
            current={formData.priority}
            onPick={(n) => { handleInputChange('priority', n); close(); }}
          />
        )}
      </TaskProperty>

      <TaskProperty {...row('duration')} label={t('fields.durationMin')} value={formData.estimatedTime ? `${formData.estimatedTime} min` : empty}>
        {() => <div className="p-2 [&_label]:sr-only"><DurationField {...p} /></div>}
      </TaskProperty>

      <CategoryProperty
        {...row('category')}
        value={formData.category}
        categories={p.categories}
        onChange={(id) => handleInputChange('category', id)}
        onAdd={() => setAddingCategory(true)}
      />
      {p.errors.category && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{p.errors.category}</p>}

      <div className="pt-2">
        <button
          type="button"
          onClick={() => handleInputChange('bookmarked', !formData.bookmarked)}
          aria-label={formData.bookmarked ? t('form.bookmarkRemove') : t('form.bookmarkAdd')}
          aria-pressed={formData.bookmarked}
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg hover:bg-[rgb(var(--color-hover))]"
        >
          <Bookmark size={20} aria-hidden="true" className={formData.bookmarked ? 'text-yellow-500' : 'text-[rgb(var(--color-text-muted))]'} fill={formData.bookmarked ? 'currentColor' : 'none'} />
        </button>
      </div>
      <ColorSettingsModal isOpen={addingCategory} onClose={() => setAddingCategory(false)} />
    </div>
  );
}

/** Statut, listes, dépendances et partage : repliés tant qu'on n'en a pas besoin. */
function CreateTaskMore(p: CreateTaskSheetProps) {
  const { t } = useT('taskModal');
  const [open, setOpen] = useState(false);
  const lists = p.lists.filter((l) => l.type !== 'smart');
  return (
    <div>
      <button
        type="button"
        data-guide-id="perso-task-form-more"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="-ml-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] md:min-h-9"
      >
        <ChevronRight size={16} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
        {t('fields.moreDetails')}
      </button>
      {open && (
        <div className="space-y-5 pt-2">
          <DraftSubtasks value={p.formData.subtasks ?? []} onChange={(subtasks) => { p.setFormData((prev) => ({ ...prev, subtasks })); p.setHasChanges(true); }} />
          <CreateStateFields form={p.formData} setForm={p.setFormData} setHasChanges={p.setHasChanges} />
          {lists.length > 0 && (
            <div role="group" aria-label={t('fields.addToList')} className="flex flex-wrap gap-1.5">
              {lists.map((list) => {
                const on = p.selectedListIds.includes(list.id);
                return (
                  <button
                    key={list.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      p.setSelectedListIds(on ? p.selectedListIds.filter((id) => id !== list.id) : [...p.selectedListIds, list.id]);
                      p.setHasChanges(true);
                    }}
                    className={`min-h-9 rounded-full px-3 text-sm font-medium ${on ? 'bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]' : 'bg-[rgb(var(--color-chip-bg))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]'}`}
                  >
                    {list.name}
                  </button>
                );
              })}
            </div>
          )}
          <DraftBlockedBy value={p.formData.blockedByIds ?? []} onChange={(blockedByIds) => { p.setFormData((prev) => ({ ...prev, blockedByIds })); p.setHasChanges(true); }} />
          <Suspense fallback={null}><DesktopCollaboratorsStep {...p} /></Suspense>
        </div>
      )}
    </div>
  );
}

const CreateTaskSheet = (p: CreateTaskSheetProps) => {
  const { t } = useT('taskModal');
  const { t: tCommon } = useT('common');
  const { formData, handleInputChange, errors } = p;
  const submit = () => {
    const missing = p.missingStep1Fields();
    if (missing.length > 0) {
      p.validateForm();
      p.dTrigger(missing);
      return;
    }
    p.handleSave();
  };

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-2xl bg-[rgb(var(--color-surface))] shadow-2xl">
      <div className="flex shrink-0 items-center gap-2 pl-6 pr-3 pt-3">
        <h2 className="min-w-0 flex-1 truncate text-label text-[rgb(var(--color-text-muted))]">{t('form.headingCreate')}</h2>
        <button type="button" onClick={p.handleClose} aria-label={t('desktop.closeForm')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))]">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <form className={`${SHEET_GRID} min-h-[26rem]`} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="space-y-4 px-6 pt-2 pb-4">
          {errors.general && (
            <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-3 text-sm font-medium text-red-700 dark:text-red-300">
              <AlertCircle size={16} aria-hidden="true" /> {errors.general}
            </div>
          )}
          <div ref={p.dRegister('name')} data-guide-id="perso-task-form-name">
            <SheetTitleField
              id="task-name"
              label={t('form.nameRequired')}
              value={formData.name}
              onChange={(v) => { handleInputChange('name', v); p.dClear('name'); }}
              placeholder={t('desktop.namePlaceholder')}
              autoFocus
              onSubmit={submit}
              invalid={!!errors.name}
            />
            {errors.name && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.name}</p>}
          </div>
          <SheetDescriptionField
            id="task-description"
            label={t('fields.description')}
            value={formData.description}
            onChange={(v) => handleInputChange('description', v)}
            placeholder={t('fields.descriptionPlaceholder')}
          />
          <CreateTaskMore {...p} />
        </div>
        <div className={SHEET_SIDE}>
          <CreateTaskProperties {...p} />
        </div>
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true" />
      </form>

      <div className="flex shrink-0 justify-end gap-2 border-t border-[rgb(var(--color-border))] px-6 py-3">
        <Button type="button" variant="ghost" size="lg" onClick={p.handleClose} disabled={p.isLoading} className="min-h-11">
          {tCommon('actions.cancel')}
        </Button>
        <Button
          type="button"
          size="lg"
          onClick={submit}
          disabled={p.isLoading}
          className={`min-h-11 !border-0 bg-[rgb(var(--color-accent-solid))] !text-[rgb(var(--color-accent-solid-foreground))] hover:bg-[rgb(var(--color-accent-solid-hover))] ${p.isFormValid() ? '' : '!opacity-40'}`}
        >
          {p.isLoading && <Loader2 size={16} className="animate-spin" data-icon="inline-start" />}
          {p.isLoading ? t('common.creating') : t('mobile.createTask')}
        </Button>
      </div>
    </div>
  );
};

export default CreateTaskSheet;
