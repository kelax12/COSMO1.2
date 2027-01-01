// Catégorie en ligne « libellé, valeur » : un clic déplie l'arbre juste dessous,
// comme dans la fiche de tâche d'équipe.
import { useMemo } from 'react';
import { Check } from 'lucide-react';
import AddCategoryButton from '@/components/AddCategoryButton';
import TaskProperty from '@/components/organization/TaskProperty';
import { buildTree, categoryPath, formatPath } from '@/modules/categories';
import type { Category, CategoryNode } from '@/modules/categories';
import { useT } from '@/i18n/useT';

interface CategoryPropertyProps {
  value: string;
  /** Sans `position` côté entreprise : l'ordre reçu fait foi. */
  categories: Array<Omit<Category, 'position'> & { position?: number }>;
  onChange: (categoryId: string) => void;
  onAdd: () => void;
  open: boolean;
  onToggle: () => void;
  guideId?: string;
  /** Lu tant que rien n'est choisi (défaut : « Aucune catégorie »). */
  placeholder?: string;
}

const CategoryProperty = ({ value, categories, onChange, onAdd, open, onToggle, guideId, placeholder }: CategoryPropertyProps) => {
  const { t } = useT('tasks');
  const list = useMemo<Category[]>(() => categories.map((c, i) => ({ ...c, position: c.position ?? i })), [categories]);
  const path = value ? formatPath(categoryPath(value, list)) : '';

  return (
    <TaskProperty
      guideId={guideId}
      label={t('fields.category')}
      value={path || <span className="font-normal text-[rgb(var(--color-text-muted))]">{placeholder ?? t('fields.categoryNone')}</span>}
      open={open}
      onToggle={onToggle}
    >
      {(close) => {
        const row = (id: string, name: string, color: string | null, depth: number) => (
          <button
            key={id || 'none'}
            type="button"
            aria-pressed={id === value}
            onClick={() => { onChange(id); close(); }}
            style={{ paddingInlineStart: `${10 + depth * 16}px` }}
            className="flex min-h-11 w-full items-center gap-2.5 rounded-lg pr-2.5 text-left text-sm text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] md:min-h-9"
          >
            {color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />}
            <span className="min-w-0 flex-1 truncate">{name}</span>
            {id === value && <Check size={16} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent))]" />}
          </button>
        );
        const nodes = (items: CategoryNode[], depth: number): React.ReactNode[] =>
          items.flatMap((n) => [row(n.category.id, n.category.name, n.category.color, depth), ...nodes(n.children, depth + 1)]);
        return (
          <>
            <div role="group" aria-label={t('fields.category')} className="max-h-64 overflow-y-auto p-1">
              {row('', t('fields.categoryNone'), null, 0)}
              {nodes(buildTree(list), 0)}
            </div>
            <div className="flex justify-end border-t border-[rgb(var(--color-border))] px-3 py-1.5">
              <AddCategoryButton onClick={onAdd} />
            </div>
          </>
        );
      }}
    </TaskProperty>
  );
};

export default CategoryProperty;
