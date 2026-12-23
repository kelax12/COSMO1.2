import { describe, it, expect } from 'vitest';
import { mentionedUserIds } from './mention-ids';

const people = [
  { userId: 'a', displayName: 'Marie' },
  { userId: 'b', displayName: 'Marie Dupont' },
  { userId: 'c', displayName: 'Paul' },
];

describe('mentionedUserIds', () => {
  it('un nom qui en commence un autre ne prévient pas les deux', () => {
    expect(mentionedUserIds('Bonjour @Marie Dupont, tu regardes ?', people)).toEqual(['b']);
    expect(mentionedUserIds('Bonjour @Marie, tu regardes ?', people)).toEqual(['a']);
  });

  it('les deux, quand les deux sont écrits', () => {
    expect(mentionedUserIds('@Marie Dupont et @Marie', people)).toEqual(['a', 'b']);
  });

  it('un nom plus long qui n est pas celui d un membre ne prévient personne', () => {
    expect(mentionedUserIds('@Mariette', people)).toEqual([]);
    expect(mentionedUserIds('sans arobase, Paul', people)).toEqual([]);
  });

  it('deux homonymes sont prévenus tous les deux', () => {
    expect(mentionedUserIds('@Paul.', [...people, { userId: 'd', displayName: 'Paul' }])).toEqual(['c', 'd']);
  });
});
