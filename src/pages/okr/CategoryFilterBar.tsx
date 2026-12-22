import React from 'react';
import { Plus, Edit2, X, Trash } from 'lucide-react';
import CustomColorSwatch from '@/components/CustomColorSwatch';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from '@/lib/toast';
import { useT } from '@/i18n/useT';
import { TAP_AREA_44_Y } from '@/components/mobile/tap-area';
import { rootCategories, childrenOfCategory, toggleRootCategory, toggleLeafCategory } from './category-filter-logic';

interface CategoryLite {
  id: string;
  name: string;
  color: string;
  /** Absent = catégorie sans hiérarchie renseignée : traitée comme racine. */
  parentId?: string | null;
}

// Minimal structural type — satisfait par useCreateCategory (perso) ET par
// useCreateTeamCategory (entreprise, mig. 148). Le composant n'utilise que .mutate.
interface CreateCategoryMutationLike {
  mutate: (
    variables: { name: string; color: string },
    options?: { onSuccess?: () => void },
  ) => void;
}

interface CategoryFilterBarProps {
  categories: CategoryLite[];
  /**
   * Filtre multi-select : catégories dont les OKR sont affichés. Vide = tous.
   * Activer une catégorie RACINE y ajoute AUSSI toutes ses sous-catégories
   * (cf. `category-filter-logic.ts`) — c'est ce qui les rend actives par
   * défaut dès qu'on ouvre leur parent. Une sous-catégorie se bascule seule.
   */
  activeCategoryIds: ReadonlySet<string>;
  setActiveCategoryIds: (next: Set<string>) => void;
  hoveredCategoryId: string | null;
  setHoveredCategoryId: (id: string | null) => void;
  editingCategoryId: string | null;
  editCategoryName: string;
  setEditCategoryName: (name: string) => void;
  editCategoryColor: string;
  setEditCategoryColor: (color: string) => void;
  startEditCategory: (cat: { id: string; name: string; color: string }) => void;
  cancelEditCategory: () => void;
  submitEditCategory: () => void;
  setCategoryToDeleteId: (id: string | null) => void;
  colorOptions: { value: string; color: string }[];
  resolveColor: (color: string) => string;
  showCreateCategory: boolean;
  setShowCreateCategory: (show: boolean) => void;
  newCategoryName: string;
  setNewCategoryName: (name: string) => void;
  newCategoryColor: string;
  setNewCategoryColor: (color: string) => void;
  createCategoryMutation: CreateCategoryMutationLike;
  /** false = lecture seule : masque édition/suppression/ajout (défaut true). */
  canManage?: boolean;
  /** true = chips agrandies (~+20%) — utilisé par la page OKR perso. */
  large?: boolean;
  /** true = bouton « Tous » actif en bleu (DA Cosmo) plutôt qu'en neutre. */
  accentAllActive?: boolean;
  /**
   * Fourni = sur mobile, ajouter/modifier/supprimer une catégorie ne se fait
   * plus DIRECTEMENT sur la page (formulaire inline, barre flottante crayon/
   * corbeille) mais uniquement via cette popup de gestion (typiquement
   * `ColorSettingsModal`). Le déclencheur « + » mobile l'appelle à la place
   * d'ouvrir le formulaire inline, et la barre flottante crayon/corbeille est
   * masquée sous `sm`. Desktop inchangé dans les deux cas — cette prop ne
   * change rien au-delà de `sm`. Absent (TeamOKRTab) = comportement d'origine.
   */
  onManageCategories?: () => void;
}

const CategoryFilterBar: React.FC<CategoryFilterBarProps> = ({
  categories,
  activeCategoryIds,
  setActiveCategoryIds,
  hoveredCategoryId,
  setHoveredCategoryId,
  editingCategoryId,
  editCategoryName,
  setEditCategoryName,
  editCategoryColor,
  setEditCategoryColor,
  startEditCategory,
  cancelEditCategory,
  submitEditCategory,
  setCategoryToDeleteId,
  colorOptions,
  resolveColor,
  showCreateCategory,
  setShowCreateCategory,
  newCategoryName,
  setNewCategoryName,
  newCategoryColor,
  setNewCategoryColor,
  createCategoryMutation,
  canManage = true,
  large = false,
  accentAllActive = false,
  onManageCategories,
}) => {
  const { t } = useT('okr');
  // Chip Spotify (docs/MOBILE.md § Chips de filtre) : pilule pleine, sans
  // bordure — l'ancien style (fond transparent + bordure) est retiré, la
  // pastille de couleur (juste en dessous) reste, seule exception demandée.
  // Taille des chips — la page OKR perso les agrandit (~+20%) via `large`.
  // Mobile : hauteur fixe `h-9`, reprise de la pilule Spotify de
  // TaskListsBar (accès rapide aux listes) — `large` ne joue plus qu'au-delà
  // de `sm` (desktop inchangé), au lieu d'agrandir aussi le mobile via
  // `min-h-touch`.
  // C-111 · les puces mesuraient 36 px de haut (`h-9`) sur `/okr`, soit sous
  // la cible de 44. Exactement le cas de C-73 : le dessin est volontairement
  // court — une pilule de 44 px de haut dans une rangée de filtres serait
  // disproportionnée —, donc la cible vit dans un pseudo-élément vertical qui
  // ne prend aucune place dans le flux.
  // ⚠️ Vertical UNIQUEMENT : un débord horizontal ferait se chevaucher deux
  // puces voisines de la même rangée, et volerait un appui à la voisine.
  const chipCls = large
    ? `inline-flex items-center gap-[7px] px-[11px] h-[38px] ${TAP_AREA_44_Y} sm:h-auto sm:gap-2 sm:px-3.5 sm:min-h-0 sm:py-[7px] rounded-full text-[13px] sm:text-[15px] font-medium transition-colors`
    : `inline-flex items-center gap-1.5 px-2.5 h-9 ${TAP_AREA_44_Y} sm:h-auto sm:min-h-0 sm:py-1 rounded-full text-xs font-medium transition-colors`;
  const dotCls = large ? 'w-[11px] h-[11px]' : 'w-2 h-2';
  // `hidden sm:inline-flex` : sur mobile, ce déclencheur est remplacé par le
  // bouton « + » du bandeau « Catégorie : » ajouté plus bas (même formulaire
  // `showCreateCategory` en dessous, seul le déclencheur change). Desktop
  // inchangé.
  const addChipCls = `hidden sm:inline-flex items-center rounded-full font-medium border border-dashed border-[rgb(var(--color-border))] text-[rgb(var(--color-text-muted))] hover:text-blue-500 hover:border-[rgb(var(--color-accent))] transition-colors sm:min-h-0 ${
    large ? 'gap-1.5 px-3.5 sm:py-[7px] text-[15px]' : 'gap-1 px-2.5 sm:py-1 text-xs'
  }`;
  // `chip-accent-solid` plutot qu'un `bg-[#1f6feb]` en dur (cf. index.css) :
  // ce bleu fonce n'existait que pour rattraper le contraste AA du theme Gris,
  // et il s'appliquait aux QUATRE themes. En Noir, ou l'accent plein est
  // quasi-blanc et son texte quasi-noir, il donnait une pastille bleu nuit
  // avec du texte noir dessus. La classe porte le duo de tokens, et le seul
  // theme qui en devie — Gris — le fait dans sa propre regle CSS.
  const allActiveCls = accentAllActive
    ? 'border-2 border-transparent chip-accent-solid'
    : 'border-2 border-transparent bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-surface))]';

  const roots = rootCategories(categories);

  // Une seule chip (racine OU sous-catégorie) : hover, édition inline,
  // bascule. Factorisée pour être rendue à la fois dans la rangée des
  // racines et dans chaque rangée de sous-catégories, sans dupliquer le
  // markup édition/suppression.
  const renderChip = (category: CategoryLite, onToggle: () => void) => {
    const isActive = activeCategoryIds.has(category.id);
    const isHovered = hoveredCategoryId === category.id;
    const isEditing = editingCategoryId === category.id;
    return (
      <div
        key={category.id}
        className="relative"
        onMouseEnter={() => setHoveredCategoryId(category.id)}
        onMouseLeave={() => setHoveredCategoryId(null)}
      >
        {/* Barre flottante d'actions au-dessus de la chip — visible au hover,
            cachée pendant l'édition (les boutons d'action passent dans le form). */}
        <AnimatePresence>
          {canManage && isHovered && !isEditing && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.15 }}
              className={`absolute -top-7 inset-x-0 mx-auto w-fit flex items-center gap-1 z-10 ${
                onManageCategories ? 'hidden sm:flex' : ''
              }`}
            >
              {/* Crayon — modifier la catégorie (nom + couleur) */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); startEditCategory(category); }}
                className="p-1 rounded bg-[rgb(var(--color-surface))] border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-muted))] hover:text-blue-600 dark:hover:text-blue-400 shadow-sm transition-colors"
                title={t('categories.edit')}
                aria-label={t('categories.edit')}
              >
                <Edit2 size={14} />
              </button>
              {/* Corbeille — supprimer la catégorie */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setCategoryToDeleteId(category.id); }}
                className="p-1 rounded bg-[rgb(var(--color-surface))] border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-muted))] hover:text-red-600 dark:hover:text-red-400 shadow-sm transition-colors"
                title={t('categories.delete')}
                aria-label={t('categories.delete')}
              >
                <Trash size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {isEditing ? (
          /* Mode édition inline — même pattern que l'édition des listes
             (TaskListsBar) : pastille couleur cyclique (Shift+clic = palette
             hex), input auto-dimensionné, OK, ✕. Pas de pilule englobante. */
          <form
            onSubmit={(e) => { e.preventDefault(); submitEditCategory(); }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={(e) => {
                if (e.shiftKey) {
                  e.currentTarget.nextElementSibling?.dispatchEvent(new MouseEvent('click'));
                  return;
                }
                const idx = colorOptions.findIndex(c => c.value === editCategoryColor);
                setEditCategoryColor(colorOptions[(idx + 1) % colorOptions.length].value);
              }}
              className="w-5 h-5 rounded-full border-2 border-white dark:border-slate-700 shadow-sm shrink-0 transition-transform hover:scale-110"
              style={{ backgroundColor: resolveColor(editCategoryColor) }}
              title={t('categories.colorHint')}
            />
            {/* Color picker hex caché — déclenché par Shift+clic sur la pastille */}
            <input
              type="color"
              value={resolveColor(editCategoryColor)}
              onChange={(e) => setEditCategoryColor(e.target.value)}
              className="sr-only"
              aria-label={t('categories.customColor')}
              tabIndex={-1}
            />
            <CustomColorSwatch
              value={resolveColor(editCategoryColor)}
              palette={colorOptions.map((c) => c.color)}
              onChange={setEditCategoryColor}
              className="w-5 h-5 rounded-full"
            />
            <input
              autoFocus
              type="text"
              value={editCategoryName}
              onChange={(e) => setEditCategoryName(e.target.value)}
              /* size adapte la largeur au contenu (fallback universel) ;
                 field-sizing:content (Chrome 123+) le fait nativement. */
              size={Math.max(editCategoryName.length + 2, 6)}
              className="px-2 py-1 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-0"
              style={{
                backgroundColor: 'rgb(var(--color-surface))',
                borderColor: 'rgb(var(--color-border))',
                color: 'rgb(var(--color-text-primary))',
                fieldSizing: 'content',
              } as React.CSSProperties}
              onKeyDown={(e) => { if (e.key === 'Escape') cancelEditCategory(); }}
            />
            <button
              type="submit"
              disabled={editCategoryName.trim().length < 2}
              className="px-2 py-1 text-xs rounded-lg bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))] font-medium disabled:opacity-40 transition-all"
            >
              OK
            </button>
            <button
              type="button"
              onClick={cancelEditCategory}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
              title={t('categories.cancel')}
            >
              <X size={12} />
            </button>
          </form>
        ) : (
          <button
            onClick={onToggle}
            className={`${chipCls} ${
              isActive
                ? 'border-2 border-transparent text-white'
                : 'border-2 border-[rgb(var(--color-chip-outline))] bg-[rgb(var(--color-chip-bg))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]'
            }`}
            style={isActive ? { backgroundColor: resolveColor(category.color) } : undefined}>
            <span
              className={`${dotCls} rounded-full shrink-0`}
              style={{ backgroundColor: isActive ? 'rgba(255,255,255,0.9)' : resolveColor(category.color) }}
              aria-hidden="true"
            />
            <span>{category.name}</span>
          </button>
        )}
      </div>
    );
  };

  /**
   * Rangées des descendants ACTIFS de `parentId`, à profondeur illimitée.
   *
   * 🔴 POURQUOI récursif. Une seule rangée d'enfants ne suffit pas dès qu'une
   * sous-catégorie a elle-même des enfants (arbre à 3 crans ou plus) : leur
   * activation cascade bien jusqu'au bout (`toggleRootCategory` couvre tous
   * les descendants), mais sans ce parcours récursif ils restaient actifs
   * SANS JAMAIS être rendus — invisibles, alors que le filtre les incluait
   * déjà. Chaque niveau reste indenté d'un cran de plus (`depth * 24px`),
   * « en dessous de la parente », qu'elle soit racine ou pas.
   */
  const renderDescendantRows = (parentId: string, depth: number): React.ReactNode => {
    if (!activeCategoryIds.has(parentId)) return null;
    const children = childrenOfCategory(parentId, categories);
    if (children.length === 0) return null;
    return (
      <React.Fragment key={parentId}>
        <div className="flex items-center gap-x-1.5 gap-y-2 flex-wrap" style={{ paddingInlineStart: depth * 24 }}>
          {children.map((child) =>
            renderChip(child, () => setActiveCategoryIds(toggleLeafCategory(child.id, activeCategoryIds))),
          )}
        </div>
        {children.map((child) => renderDescendantRows(child.id, depth + 1))}
      </React.Fragment>
    );
  };

  return (
    <div className="flex flex-col gap-1.5 mb-6" data-tutorial-id="okr-category-filter" data-guide-id="perso-okr-categories">
      {/* Bandeau mobile — reprend le système de TaskListsBar (« Liste » +
          bouton « + ») : un label et un déclencheur compact au lieu de la
          pilule en pointillés « + Nouvelle catégorie » dans la rangée de
          chips. Desktop inchangé (chips + pilule pointillée intactes). */}
      {canManage && (
        <div className="sm:hidden flex items-center justify-between">
          <h2 className="text-label font-semibold text-[rgb(var(--color-text-secondary))]">
            {t('categories.mobileLabel')}
          </h2>
          <button
            onClick={() => (onManageCategories ? onManageCategories() : setShowCreateCategory(true))}
            aria-label={t('categories.new')}
            className="flex items-center justify-center min-w-touch min-h-touch rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 active:bg-blue-100 dark:active:bg-blue-900/40 transition-colors"
          >
            <Plus size={20} />
          </button>
        </div>
      )}

      {/* Rangée des RACINES uniquement — les sous-catégories n'apparaissent
          qu'une fois leur parent activé (rangées ci-dessous). Style
          « pastilles » du mode entreprise, appliqué aux deux modes : « Tous »
          + chips colorées (pastille + fond plein si active). */}
      <div className="flex items-center gap-x-1.5 gap-y-2 flex-wrap">
        <button
          onClick={() => setActiveCategoryIds(new Set())}
          className={`${chipCls} ${
            activeCategoryIds.size === 0
              ? allActiveCls
              : 'border-2 border-[rgb(var(--color-chip-outline))] bg-[rgb(var(--color-chip-bg))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]'
          }`}>
          {t('categories.all')}
        </button>
        {roots.map((category) =>
          renderChip(category, () => setActiveCategoryIds(toggleRootCategory(category.id, activeCategoryIds, categories))),
        )}

        {canManage && (
          <AnimatePresence mode="wait">
            {!showCreateCategory ? (
              <motion.button
                key="add-btn"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                // « + » seul ; avec une popup de gestion fournie
                // (page OKR perso), il l'ouvre au lieu du formulaire inline.
                onClick={() => (onManageCategories ? onManageCategories() : setShowCreateCategory(true))}
                className={addChipCls}
                title={t('categories.new')}
                aria-label={t('categories.new')}
              >
                <Plus size={14} aria-hidden="true" />
              </motion.button>
            ) : (
              <motion.form
                key="add-form"
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = newCategoryName.trim();
                  if (name.length < 2) {
                    toast.error(t('page.categoryNameTooShort'));
                    return;
                  }
                  createCategoryMutation.mutate({ name, color: newCategoryColor }, {
                    onSuccess: () => {
                      setNewCategoryName('');
                      setNewCategoryColor('blue');
                      setShowCreateCategory(false);
                    }
                  });
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    const idx = colorOptions.findIndex(c => c.value === newCategoryColor);
                    setNewCategoryColor(colorOptions[(idx + 1) % colorOptions.length].value);
                  }}
                  className="w-5 h-5 rounded-full border-2 border-white dark:border-slate-700 shadow-sm shrink-0 transition-transform hover:scale-110"
                  style={{ backgroundColor: colorOptions.find(c => c.value === newCategoryColor)?.color || resolveColor(newCategoryColor) }}
                  title={t('categories.changeColor')}
                />
                <CustomColorSwatch
                  value={resolveColor(newCategoryColor)}
                  palette={colorOptions.map((c) => c.color)}
                  onChange={setNewCategoryColor}
                  className="w-5 h-5 rounded-full"
                />
                <input
                  autoFocus
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder={t('categories.namePlaceholder')}
                  className="px-3 py-1 text-sm rounded-full border focus:outline-none focus:ring-2 focus:ring-blue-500 w-40"
                  style={{
                    backgroundColor: 'rgb(var(--color-surface))',
                    borderColor: 'rgb(var(--color-border))',
                    color: 'rgb(var(--color-text-primary))'
                  }}
                  onKeyDown={(e) => { if (e.key === 'Escape') { setShowCreateCategory(false); setNewCategoryName(''); } }}
                />
                <button
                  type="submit"
                  disabled={newCategoryName.trim().length < 2}
                  className="px-3 py-1 text-sm rounded-full bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))] font-medium disabled:opacity-40 transition-all"
                >
                  {t('categories.create')}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowCreateCategory(false); setNewCategoryName(''); }}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                >
                  <X size={13} />
                </button>
              </motion.form>
            )}
          </AnimatePresence>
          )}
      </div>

      {/* Une rangée par racine ACTIVE qui a des enfants, indentée vers la
          droite — « en dessous de la parente ». Une racine désactivée ou sans
          sous-catégorie ne produit aucune rangée. */}
      {roots.map((root) => renderDescendantRows(root.id, 1))}
    </div>
  );
};

export default CategoryFilterBar;
