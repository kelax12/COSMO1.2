// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { exportHabitsCSV } from './csv-export';
import type { Habit } from '@/modules/habits';

// Portabilité (RGPD art. 20) : l'export des habitudes sort CHAQUE jour coché,
// pas seulement leur nombre. L'appelant (DataTab) passe l'historique complet
// relu par `fetchAllForExport`, au-delà de la fenêtre de `get_my_habits`.

const telecharges: Promise<string>[] = [];

beforeEach(() => {
  telecharges.length = 0;
  let dernierBlob: Blob | null = null;
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
    dernierBlob = b as Blob;
    return 'blob:test';
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
    telecharges.push(dernierBlob!.text());
  });
});

afterEach(() => vi.restoreAllMocks());

const BOM = new RegExp(`^${String.fromCharCode(0xfeff)}`);

const habit: Habit = {
  id: 'h1', name: 'Lire', frequency: 'daily', estimatedTime: 20, color: 'blue', icon: 'book',
  // Ordre d'insertion volontairement mélangé, une clé décochée, une clé invalide, un jour futur.
  completions: { '2026-03-02': true, '2019-01-05': true, '2024-07-14': false, 'pas-un-jour': true, '2999-01-01': true },
  createdAt: '2019-01-01T00:00:00.000Z',
};

describe('export des habitudes', () => {
  it('liste chaque jour coche, trie, y compris au-dela de 400 jours', async () => {
    exportHabitsCSV([habit]);
    const [entete, ligne] = (await telecharges[0]).replace(BOM, '').split('\n');
    const colonnes = entete.split(',');
    const cellules = ligne.split(',');
    const i = colonnes.indexOf('Jours cochés');
    expect(i).toBeGreaterThan(-1);
    expect(cellules[i]).toBe('2019-01-05 2026-03-02');
    expect(cellules[colonnes.indexOf('Complétions')]).toBe('2');
  });

  it('le total serveur prime pour le nombre, les jours restent ceux recus', async () => {
    exportHabitsCSV([{ ...habit, completionsTotal: 7 }]);
    const [entete, ligne] = (await telecharges[0]).replace(BOM, '').split('\n');
    const colonnes = entete.split(',');
    expect(ligne.split(',')[colonnes.indexOf('Complétions')]).toBe('7');
  });
});
