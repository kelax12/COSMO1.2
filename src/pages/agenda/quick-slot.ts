// Le créneau choisi dans la grille de l'agenda. Ordinateur : une petite carte de
// création rapide. Téléphone : la fiche complète, la même qu'avec « Créer ».
import { useState } from 'react';
import type { Task } from '@/modules/tasks';

export interface TimeSlot { start: string; end: string }
type QuickSlot = TimeSlot & { x: number; y: number };

interface Params {
  create: (event: TimeSlot & { title: string; color?: string }) => void;
  /** Efface la sélection des grilles. */
  unselect: () => void;
  /** Ouvre la fiche complète sur ce créneau, au lieu de la carte, quand `fullForm`. */
  fullForm: boolean;
  openForm: (slot: TimeSlot) => void;
}

export function useQuickSlot({ create, unselect, fullForm, openForm }: Params) {
  const [quickSlot, setQuickSlot] = useState<QuickSlot | null>(null);

  const handleSlot = (slot: QuickSlot) => {
    if (fullForm) openForm({ start: slot.start, end: slot.end });
    else setQuickSlot(slot);
  };

  const handleQuickClose = () => {
    setQuickSlot(null);
    setTimeout(unselect, 50);
  };

  const handleQuickCreate = (title: string, color?: string) => {
    if (!quickSlot) return;
    create({ title, start: quickSlot.start, end: quickSlot.end, color });
    handleQuickClose();
  };

  return { quickSlot, handleSlot, handleQuickClose, handleQuickCreate };
}

/** Tâche vide dont `EventModal` tire un nouvel événement. Constante : une nouvelle à chaque rendu relirait la fiche. */
export const EVENT_DRAFT: Task = { id: '', name: '', priority: 3, category: '', deadline: '', estimatedTime: 60, createdAt: '', bookmarked: false, completed: false };
