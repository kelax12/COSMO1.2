// Palette nominée des listes + résolution couleur (hex perso OU nom de palette).
// Partagé entre TasksPage, TaskListsBar et ListActionsSheet.
import type { KeyOf } from '@/i18n/catalog';

export const colorOptions: { value: string; color: string; nameKey: KeyOf<'tasks'> }[] = [
  { value: 'blue', color: '#3B82F6', nameKey: 'addToList.color_blue' },
  { value: 'red', color: '#EF4444', nameKey: 'addToList.color_red' },
  { value: 'green', color: '#10B981', nameKey: 'addToList.color_green' },
  { value: 'purple', color: '#8B5CF6', nameKey: 'addToList.color_purple' },
  { value: 'orange', color: '#F97316', nameKey: 'addToList.color_orange' },
  { value: 'yellow', color: '#F59E0B', nameKey: 'addToList.color_yellow' },
  { value: 'pink', color: '#EC4899', nameKey: 'addToList.color_pink' },
  { value: 'indigo', color: '#6366F1', nameKey: 'addToList.color_indigo' },
];

// Résout la couleur affichée : si c'est un hex personnalisé (#RRGGBB),
// on l'utilise tel quel. Sinon on cherche dans la palette nominée.
export const resolveListColor = (color: string): string => {
  if (typeof color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(color)) return color;
  return colorOptions.find(c => c.value === color)?.color || '#3B82F6';
};
