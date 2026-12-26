// Création rapide de l'agenda : le créneau choisi dans la grille, de la carte
// (ou de la feuille mobile) jusqu'à la création ou au formulaire complet.
import { useState } from 'react';
import type { Task } from '@/modules/tasks';

export interface TimeSlot { start: string; end: string }
/** Créneau pré-rempli du formulaire complet, avec ce que la création rapide avait déjà reçu. */
export interface PrefilledSlot extends TimeSlot { name?: string; category?: string }
type QuickSlot = TimeSlot & { x: number; y: number };

interface Params {
  create: (event: TimeSlot & { title: string; color?: string }) => void;
  /** Efface la sélection des grilles. */
  unselect: () => void;
  openForm: (slot: PrefilledSlot) => void;
}

export function useQuickSlot({ create, unselect, openForm }: Params) {
  const [quickSlot, setQuickSlot] = useState<QuickSlot | null>(null);

  const handleQuickClose = () => {
    setQuickSlot(null);
    setTimeout(unselect, 50);
  };

  const handleQuickCreate = (title: string, color?: string) => {
    if (!quickSlot) return;
    create({ title, start: quickSlot.start, end: quickSlot.end, color });
    handleQuickClose();
  };

  /** « Plus de détails » : le formulaire complet reprend le créneau et la saisie. */
  const handleQuickMore = (name: string, category: string) => {
    if (quickSlot) openForm({ start: quickSlot.start, end: quickSlot.end, name, category });
    handleQuickClose();
  };

  return { quickSlot, setQuickSlot, handleQuickClose, handleQuickCreate, handleQuickMore };
}

/** Tâche vide dont `EventModal` tire un nouvel événement. */
export function eventDraft(slot: PrefilledSlot | null): Task {
  return { id: '', name: slot?.name ?? '', priority: 3, category: slot?.category ?? '', deadline: '', estimatedTime: 60, createdAt: '', bookmarked: false, completed: false };
}
