import React, { useRef } from 'react';
import { ChevronRight, ChevronDown, ChevronUp, Plus, FolderInput, Trash2, MoreHorizontal, ArrowUpDown, Pencil } from 'lucide-react';
import { useT } from '@/i18n/useT';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';

/**
 * Une ligne de l'arbre des catégories dans la modale de gestion.
 *
 * ⚠️ Rôles ARIA d'arbre : la ligne est un `treeitem`, elle porte son niveau et
 * son état déplié. Sans eux, un lecteur d'écran lit une liste plate, et
 * l'indentation visuelle ne dit rien.
 *
 * ⚠️ `aria-level` commence à 1 pour une racine, comme `treeDepth`.
 */
interface CategoryTreeRowProps {
  id: string;
  name: string;
  color: string;
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
  onToggle: () => void;
  onNameChange: (name: string) => void;
  onColorChange: (color: string) => void;
  onAddChild: () => void;
  onMove: () => void;
  onDelete: () => void;
  /** Vrai quand la profondeur maximale est atteinte : « + » est désactivé. */
  atMaxDepth: boolean;
  /** « Modifier l'ordre » dans le menu d'actions. */
  onStartReorder?: () => void;
  /** Fourni = flèches monter/descendre à droite du menu (mode réordonnancement). */
  reorder?: { canUp: boolean; canDown: boolean; onUp: () => void; onDown: () => void };
}

const CategoryTreeRow: React.FC<CategoryTreeRowProps> = ({
  id, name, color, depth, hasChildren, isExpanded,
  onToggle, onNameChange, onColorChange, onAddChild, onMove, onDelete, atMaxDepth,
  onStartReorder, reorder,
}) => {
  const { t } = useT('tasks');
  const nameRef = useRef<HTMLInputElement>(null);
  // « Renommer » : le menu rend le focus à son bouton en se fermant, on le donne au nom.
  const renaming = useRef(false);

  return (
    <div
      role="treeitem"
      aria-level={depth}
      aria-expanded={hasChildren ? isExpanded : undefined}
      // Repris par les tests, et utile pour retrouver une ligne précise dans
      // l'arbre sans dépendre du texte affiché (qui change avec la locale).
      data-category-id={id}
      className="group flex min-h-11 items-center gap-1 rounded-lg px-2 transition-colors hover:bg-[rgb(var(--color-hover))] focus-within:bg-[rgb(var(--color-hover))]"
      style={{ paddingInlineStart: `${8 + (depth - 1) * 24}px` }}
    >
      {/* La pastille est le sélecteur de couleur. */}
      <div className="relative flex h-11 w-7 shrink-0 items-center justify-center">
        <span className="size-3 rounded-full transition-transform group-hover:scale-125" style={{ backgroundColor: color }} aria-hidden="true" />
        <input
          type="color"
          value={color}
          onChange={(e) => onColorChange(e.target.value)}
          aria-label={t('colorModal.colorFor', { name })}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>

      <input
        ref={nameRef}
        type="text"
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        aria-label={t('colorModal.nameFor', { name })}
        placeholder={t('colorModal.namePlaceholder')}
        className="no-input-chrome min-h-11 min-w-0 flex-1 bg-transparent px-1 text-sm text-[rgb(var(--color-text-primary))] placeholder:text-[rgb(var(--color-text-muted))] focus:outline-none"
      />

      {hasChildren && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={isExpanded ? t('colorModal.collapse') : t('colorModal.expand')}
          className="flex min-h-11 min-w-9 shrink-0 items-center justify-center text-[rgb(var(--color-text-muted))] transition-colors hover:text-[rgb(var(--color-text-primary))]"
        >
          {isExpanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
        </button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t('colorModal.moreActions', { name })}
            className="min-w-11 min-h-11 flex items-center justify-center shrink-0 text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-primary))] transition [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 group-focus-within:!opacity-100 data-[state=open]:!opacity-100"
          >
            <MoreHorizontal size={16} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        {/* z-[10000] : le menu doit passer AU-DESSUS de la modale (z-[80]),
            comme dans AssigneesPicker. */}
        <DropdownMenuContent
          align="end"
          className="z-[10000]"
          onCloseAutoFocus={(e) => {
            if (!renaming.current) return;
            renaming.current = false;
            e.preventDefault();
            nameRef.current?.focus();
            nameRef.current?.select();
          }}
        >
          <DropdownMenuItem onClick={() => { renaming.current = true; }}>
            <Pencil size={14} aria-hidden="true" /> {t('colorModal.rename')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={onAddChild}
            disabled={atMaxDepth}
            title={atMaxDepth ? t('colorModal.maxDepthReached') : undefined}
          >
            <Plus size={14} aria-hidden="true" /> {t('colorModal.createSubcategory')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onMove}>
            <FolderInput size={14} aria-hidden="true" /> {t('colorModal.moveTitle')}
          </DropdownMenuItem>
          {onStartReorder && (
            <DropdownMenuItem onClick={onStartReorder}>
              <ArrowUpDown size={14} aria-hidden="true" /> {t('colorModal.reorder')}
            </DropdownMenuItem>
          )}
          {/* !text-red-500 (icône) : même correctif que list.tsx (rowMenu.delete) —
              le sélecteur Tailwind data-[variant=destructive]:*:[svg]:!text-destructive
              de dropdown-menu.tsx ne s'applique pas, l'icône reste grise au
              survol sans cet override explicite (cf. f563586d).
              max-sm:!text-[rgb(var(--color-error))] (texte, mobile) : le rouge
              par défaut de `variant="destructive"` vient de `--destructive`
              (hsl(0 84% 60%) ≈ red-500), la teinte que C-23 (index.css) a
              écartée pour le texte faute de contraste WCAG AA — `--color-error`
              (red-600, 4,83:1) est la bonne. Desktop laissé tel quel : demande
              mobile uniquement. */}
          <DropdownMenuItem onClick={onDelete} variant="destructive" className="max-sm:!text-[rgb(var(--color-error))]">
            <Trash2 size={14} aria-hidden="true" className="!text-red-500" /> {t('colorModal.deleteTitle')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {reorder && (
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={reorder.onUp}
            disabled={!reorder.canUp}
            aria-label={t('colorModal.moveUp', { name })}
            className="min-w-9 min-h-11 flex items-center justify-center text-blue-600 dark:text-blue-400 disabled:opacity-30"
          >
            <ChevronUp size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={reorder.onDown}
            disabled={!reorder.canDown}
            aria-label={t('colorModal.moveDown', { name })}
            className="min-w-9 min-h-11 flex items-center justify-center text-blue-600 dark:text-blue-400 disabled:opacity-30"
          >
            <ChevronDown size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};

export default CategoryTreeRow;
