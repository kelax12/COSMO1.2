import React, { useState } from 'react';
import { Check, Plus, Settings2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { TouchTarget } from '@/components/mobile';
import { buildTree, useCreateCategory, type Category, type CategoryNode } from '@/modules/categories';
import { CATEGORY_COLORS, getColorHex, textOnCategoryColor } from '@/lib/category-colors';
import { useT } from '@/i18n/useT';

type SheetCategory = Pick<Category, 'id' | 'name' | 'color'> & { parentId?: string | null; position?: number };

interface Props {
  open: boolean;
  onClose: () => void;
  categories: SheetCategory[];
  /** Chaîne vide : aucune. */
  selectedId: string;
  /** Rappelé avec la catégorie touchée, ou la chaîne vide. La feuille se ferme d'elle-même. */
  onPick: (id: string) => void;
  /** Libellé du choix vide : « Sans catégorie » par défaut, « Toutes » pour un filtre. */
  emptyLabel?: string;
  /** Filtre : pas de création ici, un accès à la gestion. */
  onManage?: () => void;
}

const treeOf = (categories: SheetCategory[]) =>
  buildTree(categories.map((c, index) => ({ ...c, parentId: c.parentId ?? null, position: c.position ?? index })) as Category[]);
const hexOf = (color: string) => (color.startsWith('#') ? color : getColorHex(color));
const paint = (color: string): React.CSSProperties => ({ backgroundColor: hexOf(color), color: textOnCategoryColor(hexOf(color)) });

/** Toute la descendance, à plat : « SEO », puis « SEO › Backlinks ». */
const descendants = (nodes: CategoryNode[], prefix = ''): { id: string; label: string }[] =>
  nodes.flatMap(({ category, children }) => [
    { id: category.id, label: `${prefix}${category.name}` },
    ...descendants(children, `${prefix}${category.name} › `),
  ]);

const Selected = () => <Check size={20} strokeWidth={3} aria-hidden="true" className="shrink-0" />;

/** Une catégorie : un bloc plein à SA couleur. Ses sous-catégories sont dedans, rien à déplier. */
const CategoryBlock: React.FC<{ node: CategoryNode; selectedId: string; onPick: (id: string) => void }> = ({ node, selectedId, onPick }) => {
  const { category, children } = node;
  const chosen = category.id === selectedId;
  const nested = children.length > 0;
  return (
    <li style={paint(category.color)} className={`min-w-0 rounded-[24px] ${nested ? 'col-span-2' : ''}`}>
      <button
        type="button"
        aria-pressed={chosen}
        onClick={() => onPick(category.id)}
        className={`flex w-full items-center justify-between gap-2 rounded-[24px] px-4 text-left ${nested ? 'min-h-[60px]' : 'h-full min-h-[84px] items-end pb-3.5 pt-3'}`}
      >
        <span className="min-w-0 font-hero text-title font-bold leading-tight tracking-[-0.03em] line-clamp-2 [overflow-wrap:anywhere]">{category.name}</span>
        {chosen && <Selected />}
      </button>
      {nested && (
        <ul className="flex flex-wrap gap-2 px-3 pb-3.5">
          {descendants(children).map(({ id, label }) => (
            <li key={id} className="min-w-0 max-w-full">
              <button
                type="button"
                aria-pressed={id === selectedId}
                onClick={() => onPick(id)}
                className={`flex min-h-touch max-w-full items-center gap-1.5 rounded-full px-4 text-body font-medium ${
                  id === selectedId
                    ? 'bg-[rgb(var(--color-text-primary))] text-[rgb(var(--sheet,var(--color-background)))]'
                    : 'bg-[rgb(var(--sheet,var(--color-background)))] text-[rgb(var(--color-text-primary))]'
                }`}
              >
                <span className="truncate">{label}</span>
                {id === selectedId && <Check size={16} strokeWidth={3} aria-hidden="true" className="shrink-0" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
};

/** Création sur place : le bloc prend la couleur qu'on lui choisit. */
const NewCategory: React.FC<{ onCreated: (id: string) => void }> = ({ onCreated }) => {
  const { t } = useT('tasks');
  const create = useCreateCategory();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CATEGORY_COLORS[0].hex);
  if (!editing) {
    return (
      <button type="button" onClick={() => setEditing(true)} className="mt-2.5 flex min-h-[60px] w-full items-center gap-2 rounded-[24px] bg-[rgb(var(--color-chip-page))] px-4 text-body font-semibold">
        <Plus size={20} strokeWidth={2.4} aria-hidden="true" />{t('categorySheet.create')}
      </button>
    );
  }
  const ready = name.trim().length >= 2 && !create.isPending;
  return (
    <form
      className="mt-2.5 rounded-[24px] p-4 transition-colors duration-200"
      style={paint(color)}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) create.mutate({ name: name.trim(), color }, { onSuccess: (created) => onCreated(created.id) });
      }}
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label={t('categorySheet.name')}
        placeholder={t('categorySheet.name')}
        enterKeyHint="done"
        className="no-input-chrome w-full bg-transparent font-hero text-title font-bold tracking-[-0.03em] text-inherit placeholder:text-inherit placeholder:opacity-80 focus:outline-none"
      />
      <div role="group" aria-label={t('categorySheet.color')} className="mt-3 grid grid-cols-8 rounded-[18px] bg-[rgb(var(--sheet,var(--color-background)))] p-1">
        {CATEGORY_COLORS.map(({ name: label, hex }) => (
          <button key={hex} type="button" aria-label={t(`categorySheet.colors.${label}`)} aria-pressed={hex === color} onClick={() => setColor(hex)} className="flex h-11 items-center justify-center">
            <span className="flex size-8 items-center justify-center rounded-full" style={paint(hex)}>
              {hex === color && <Check size={18} strokeWidth={3} aria-hidden="true" />}
            </span>
          </button>
        ))}
      </div>
      <button type="submit" disabled={!ready} className="mt-3 min-h-[48px] w-full rounded-full bg-[rgb(var(--color-text-primary))] text-body font-semibold text-[rgb(var(--sheet,var(--color-background)))] disabled:opacity-60">
        {t('categorySheet.save')}
      </button>
    </form>
  );
};

/**
 * Le sélecteur de catégorie du téléphone, un seul pour toutes les fiches et le
 * filtre d'Objectifs. Dialogue Radix : il s'ouvre au-dessus d'une fiche, Radix ou maison.
 */
const CategorySheet: React.FC<Props> = ({ open, onClose, categories, selectedId, onPick, emptyLabel, onManage }) => {
  const { t } = useT('tasks');
  const { t: tCommon } = useT('common');
  const pick = (id: string) => { onClose(); onPick(id); };
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent
        aria-describedby={undefined}
        variant="bottom-sheet"
        showCloseButton={false}
        overlayClassName="z-[10040] bg-black/50 backdrop-blur-none"
        className="m-paper inset-x-0 bottom-0 z-[10050] flex max-h-[88dvh] max-w-none flex-col gap-0 rounded-t-sheet border-0 p-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 px-gutter pb-1 pt-3">
          <DialogTitle className="m-headline-sm text-display">{t('fields.category')}</DialogTitle>
          <TouchTarget aria-label={tCommon('actions.close')} onClick={onClose} className="-mr-2.5"><X size={24} aria-hidden="true" /></TouchTarget>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2" data-scroll-area>
          <button
            type="button"
            aria-pressed={!selectedId}
            onClick={() => pick('')}
            className="mb-2.5 flex min-h-[52px] w-full items-center justify-between gap-2 rounded-[24px] bg-[rgb(var(--color-chip-page))] px-4 text-left text-body font-semibold"
          >
            {emptyLabel ?? tCommon('noCategory')}
            {!selectedId && <Selected />}
          </button>
          <ul className="grid grid-cols-2 gap-2.5">
            {treeOf(categories).map((node) => <CategoryBlock key={node.category.id} node={node} selectedId={selectedId} onPick={pick} />)}
          </ul>
          {onManage ? (
            <button type="button" onClick={() => { onClose(); onManage(); }} className="mt-2.5 flex min-h-[52px] w-full items-center gap-2 px-4 text-body font-semibold text-[rgb(var(--color-accent))]">
              <Settings2 size={20} aria-hidden="true" />{t('categorySheet.manage')}
            </button>
          ) : <NewCategory onCreated={pick} />}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CategorySheet;
