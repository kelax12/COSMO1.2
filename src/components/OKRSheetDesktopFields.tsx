// Partie gauche de l'objectif perso sur grand écran, au style de la fiche de
// tâche : titre et description sans cadre, puis des lignes « libellé, valeur ».
import AddCategoryButton from './AddCategoryButton';
import CategoryTreeSelect from '@/components/category/CategoryTreeSelect';
import TaskProperty from '@/components/organization/TaskProperty';
import { SheetDescriptionField, SheetTitleField } from '@/components/sheet-fields';
import { DateCalendarPanel } from '@/components/ui/date-picker';
import { formatDate } from '@/i18n/format';
import type { Category } from '@/modules/categories';
import { useT } from '@/i18n/useT';

interface OKRSheetDesktopFieldsProps {
  title: string;
  onTitle: (v: string) => void;
  description: string;
  onDescription: (v: string) => void;
  category: string;
  onCategory: (v: string) => void;
  categories: Category[];
  onAddCategory: () => void;
  /** `yyyy-mm-dd`. */
  endDate: string;
  onEndDate: (v: string) => void;
  dateOpen: boolean;
  onToggleDate: () => void;
}

const OKRSheetDesktopFields = ({
  title, onTitle, description, onDescription, category, onCategory, categories, onAddCategory,
  endDate, onEndDate, dateOpen, onToggleDate,
}: OKRSheetDesktopFieldsProps) => {
  const { t } = useT('okr');
  return (
    <>
      <div data-guide-id="perso-okr-form-title">
        <SheetTitleField id="okr-title" label={t('modal.objective')} value={title} onChange={onTitle} autoFocus placeholder={t('modalSheet.titlePlaceholder')} />
      </div>
      <SheetDescriptionField id="okr-desc" label={t('modal.descriptionLabel')} value={description} onChange={onDescription} placeholder={t('modal.addDescription')} />
      <div className="space-y-2">
        <TaskProperty
          popup
          guideId="perso-okr-form-deadline"
          label={t('modal.deadline')}
          value={endDate ? formatDate(new Date(`${endDate}T12:00:00`), { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}
          open={dateOpen}
          onToggle={onToggleDate}
        >
          {(close) => (
            <div className="[&_[data-slot=calendar]]:bg-transparent">
              <DateCalendarPanel value={endDate} onSelect={(day) => { if (day) onEndDate(day); close(); }} />
            </div>
          )}
        </TaskProperty>
        <div className="pt-2">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-label text-[rgb(var(--color-text-muted))]">{t('modal.category')}</span>
            {/* Créer une catégorie sans quitter le modal (pattern unifié). */}
            <AddCategoryButton onClick={onAddCategory} />
          </div>
          <CategoryTreeSelect value={category} onChange={onCategory} categories={categories} />
        </div>
      </div>
    </>
  );
};

export default OKRSheetDesktopFields;
