// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { exportProfileCSV } from './csv-export';

// Portabilité (RGPD art. 20) : le pseudo et les réglages de visibilité sont
// choisis par la personne, ils sortent donc avec son nom et son adresse.

let texte: Promise<string>;

beforeEach(() => {
  let dernierBlob: Blob | null = null;
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
    dernierBlob = b as Blob;
    return 'blob:test';
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
    texte = dernierBlob!.text();
  });
});
afterEach(() => vi.restoreAllMocks());

const compte = { id: 'u1', name: 'Ada', email: 'ada@example.com' };

describe('export du profil', () => {
  it('porte le pseudo, le profil public et chaque niveau de visibilité', async () => {
    exportProfileCSV({
      ...compte,
      social: {
        username: 'ada_l',
        publicProfile: true,
        preferences: {
          defaultVisibilityHabits: 'friends', defaultVisibilityOkrs: 'private',
          statsTasksVisibility: 'public', statsHabitsVisibility: 'private',
          statsKrVisibility: 'private', statsAgendaVisibility: 'private', worktimeVisibility: 'friends',
        },
      },
    });
    const lignes = (await texte).split('\n');
    expect(lignes).toContain('Pseudo,ada_l');
    expect(lignes).toContain('Profil public,oui');
    expect(lignes).toContain('Visibilité par défaut des habitudes,friends');
    expect(lignes).toContain('Visibilité des tâches de la semaine,public');
    expect(lignes).toContain('Visibilité du temps travaillé,friends');
  });

  it('sans profil social, l identité sort quand même', async () => {
    exportProfileCSV({ ...compte, social: null });
    expect((await texte).split('\n')).toContain('Email,ada@example.com');
  });
});
