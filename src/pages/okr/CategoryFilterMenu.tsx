import React, { useState } from 'react';
import { Check, Settings2 } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useT } from '@/i18n/useT';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import CategorySheet from '@/components/category/CategorySheet';
import { rootCategories, childrenOfCategory, toggleRootCategory } from './category-filter-logic';

export interface CategoryLite {
  id: string;
  name: string;
  color: string;
  parentId?: string | null;
}

export interface CategoryFilterProps {
  categories: CategoryLite[];
  activeCategoryIds: ReadonlySet<string>;
  setActiveCategoryIds: (next: Set<string>) => void;
  resolveColor: (color: string) => string;
  onManageCategories: () => void;
}

/** La catégorie choisie : la racine, quand une racine emporte ses sous-catégories. */
export const selectedCategory = (categories: CategoryLite[], active: ReadonlySet<string>) =>
  categories.find((c) => active.has(c.id) && !(c.parentId && active.has(c.parentId)));

/** Menu « Catégories » de la page Objectifs (feuille `CategorySheet` sur téléphone) ; le déclencheur est l'enfant. */
const CategoryFilterMenu: React.FC<CategoryFilterProps & { children: React.ReactElement<React.ComponentProps<'button'>> }> = ({
  categories, activeCategoryIds, setActiveCategoryIds, resolveColor, onManageCategories, children,
}) => {
  const { t } = useT('okr');
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const selected = selectedCategory(categories, activeCategoryIds);
  if (isMobile) {
    const pick = (id: string) => {
      const picked = categories.find((c) => c.id === id);
      if (!picked) setActiveCategoryIds(new Set());
      else setActiveCategoryIds(picked.parentId ? new Set([id]) : toggleRootCategory(id, new Set(), categories));
    };
    return (
      <>
        {React.cloneElement(children, { onClick: () => setOpen(true), 'aria-haspopup': 'dialog', 'aria-expanded': open })}
        <CategorySheet
          open={open}
          onClose={() => setOpen(false)}
          categories={categories}
          selectedId={selected?.id ?? ''}
          onPick={pick}
          emptyLabel={t('categories.allLong')}
          onManage={onManageCategories}
        />
      </>
    );
  }
  const item = (key: string, text: string, active: boolean, onPick: () => void, color?: string, indent = false) => (
    <DropdownMenuItem key={key} onClick={onPick} className={indent ? 'pl-7' : undefined}>
      {color && <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />}
      <span className="flex-1 truncate">{text}</span>
      {active && <Check size={16} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent))]" />}
    </DropdownMenuItem>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto min-w-56">
        {item('all', t('categories.allLong'), activeCategoryIds.size === 0, () => setActiveCategoryIds(new Set()))}
        {rootCategories(categories).flatMap((root) => [
          item(root.id, root.name, selected?.id === root.id, () => setActiveCategoryIds(toggleRootCategory(root.id, new Set(), categories)), resolveColor(root.color)),
          ...childrenOfCategory(root.id, categories).map((child) =>
            item(child.id, child.name, selected?.id === child.id, () => setActiveCategoryIds(new Set([child.id])), resolveColor(child.color), true)),
        ])}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onManageCategories} className="text-[rgb(var(--color-accent))]">
          <Settings2 size={16} aria-hidden="true" /> {t('categories.manage')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default CategoryFilterMenu;
