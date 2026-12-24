import { useState } from 'react';

/** Objectifs dépliés sur ordinateur : aucun à l'arrivée, plusieurs à la fois ensuite. */
export function useOpenObjectives() {
  const [openIds, setOpenIds] = useState<string[]>([]);
  const toggle = (id: string) =>
    setOpenIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const open = (id: string) => setOpenIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
  return { openIds, toggle, open };
}
