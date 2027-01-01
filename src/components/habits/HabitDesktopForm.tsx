// Corps grand écran de la fenêtre d'habitude, au style de la fiche de tâche :
// à gauche ce qu'on écrit, à droite ce qui règle.
import { useState, type FormEvent } from 'react';
import CategoryProperty from '@/components/category/CategoryProperty';
import { SHEET_GRID, SHEET_SIDE, SheetTitleField } from '@/components/sheet-fields';
import HabitDaysPicker from '@/components/habits/HabitDaysPicker';
import { HabitAutoTaskCheckbox } from '@/components/habits/use-habit-auto-task';
import type { HabitFormData } from '@/components/habits/habit-form';
import type { Category } from '@/modules/categories';
import { useT } from '@/i18n/useT';

interface HabitDesktopFormProps {
  formData: HabitFormData;
  onPatch: (patch: Partial<HabitFormData>) => void;
  onName: (name: string) => void;
  nameRef: (el: HTMLElement | null) => void;
  nameInvalid: boolean;
  categoryId: string;
  categories: Category[];
  onCategory: (cat: Category | undefined) => void;
  onAddCategory: () => void;
  autoTaskChecked: boolean;
  onAutoTask: (checked: boolean) => void;
  onSubmit: () => void;
}

const HabitDesktopForm = (p: HabitDesktopFormProps) => {
  const { t } = useT('habits');
  const [categoryOpen, setCategoryOpen] = useState(false);
  const submit = (e: FormEvent) => { e.preventDefault(); p.onSubmit(); };

  return (
    <form id="habit-form" onSubmit={submit} data-scroll-area className={`${SHEET_GRID} md:min-h-[18rem]`}>
      <div className="space-y-4 px-6 pt-2 pb-4">
        <div ref={p.nameRef} data-guide-id="perso-habit-form-name">
          <SheetTitleField
            id="habit-name"
            label={t('modal.nameLabel')}
            value={p.formData.name}
            onChange={p.onName}
            placeholder={t('modal.namePlaceholder')}
            invalid={p.nameInvalid}
            onSubmit={p.onSubmit}
            autoFocus
          />
        </div>
        <HabitAutoTaskCheckbox checked={p.autoTaskChecked} onChange={p.onAutoTask} label={t('modal.autoTask')} className="gap-2 text-sm" />
      </div>
      <div className={SHEET_SIDE}>
        <div className="md:space-y-2">
          <div data-guide-id="perso-habit-form-time" className="flex items-center justify-between gap-3 py-1.5">
            <label htmlFor="habit-time" className="text-label text-[rgb(var(--color-text-muted))]">{t('modal.timeLabel')}</label>
            <input
              id="habit-time"
              type="number"
              min="1"
              placeholder="min"
              value={p.formData.estimatedTime || ''}
              onChange={(e) => p.onPatch({ estimatedTime: Number(e.target.value) })}
              className="min-h-9 w-20 rounded-lg bg-transparent px-2 text-right text-sm font-medium text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
            />
          </div>
          <div data-guide-id="perso-habit-form-color">
            <CategoryProperty
              value={p.categoryId}
              placeholder={t('modal.pickCategory')}
              categories={p.categories}
              onChange={(id) => p.onCategory(p.categories.find((c) => c.id === id))}
              onAdd={p.onAddCategory}
              open={categoryOpen}
              onToggle={() => setCategoryOpen((v) => !v)}
            />
          </div>
          <div className="-mx-4">
            <HabitDaysPicker variant="row" value={p.formData.scheduledDays} onChange={(scheduledDays) => p.onPatch({ scheduledDays })} />
          </div>
        </div>
      </div>
    </form>
  );
};

export default HabitDesktopForm;
