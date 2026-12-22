// Bloc blanc d'un groupe de tâches : les CELLULES portent le fond et les bords,
// jamais la ligne, pour laisser la marge (titre du groupe) sur le fond de page.
export const cardCell = (first: boolean, last: boolean, selected = false): string => [
  'px-2 py-1.5 whitespace-nowrap border-[rgb(var(--color-border))] data-[edge=start]:border-l data-[edge=end]:border-r transition-colors',
  selected ? 'bg-[rgb(var(--color-accent)/0.1)]' : 'bg-[rgb(var(--color-surface))] group-hover/row:bg-[rgb(var(--color-hover))]',
  first ? 'border-t data-[edge=start]:rounded-tl-2xl data-[edge=end]:rounded-tr-2xl' : 'border-t border-t-[rgb(var(--color-border-muted))]',
  last ? 'border-b data-[edge=start]:rounded-bl-2xl data-[edge=end]:rounded-br-2xl' : '',
].join(' ');
