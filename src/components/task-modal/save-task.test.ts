// L'enregistrement d'une fiche n'écrit que ce que la personne a changé : une
// autre fenêtre a pu modifier le reste pendant que la fiche était ouverte.
import { describe, it, expect } from 'vitest';
import { changedTaskFields, type TaskSaveFormData } from './save-task';

const OPENED: TaskSaveFormData = {
  name: 'Rapport', description: 'Plan', priority: 2, category: 'c1', deadline: '2026-12-30',
  estimatedTime: 30, completed: false, bookmarked: false, isFromOKR: false, krId: '', recurrence: 'none', subtasks: [],
};

describe('changedTaskFields', () => {
  it('ne renvoie que le champ modifié', () => {
    expect(changedTaskFields(OPENED, { ...OPENED, name: 'Rapport final' })).toEqual({ name: 'Rapport final' });
  });

  it('une description effacée part vide, pas absente (absente, la base garderait l ancienne)', () => {
    expect(changedTaskFields(OPENED, { ...OPENED, description: '  ' })).toEqual({ description: '' });
  });

  it('rien de modifié : rien à écrire', () => {
    expect(changedTaskFields(OPENED, { ...OPENED })).toEqual({});
  });

  it('ne porte jamais `completed`', () => {
    expect(changedTaskFields(OPENED, { ...OPENED, completed: true })).toEqual({});
  });
});
