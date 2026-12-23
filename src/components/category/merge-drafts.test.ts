import { describe, it, expect } from 'vitest';
import type { Category } from '@/modules/categories';
import { adoptCreatedId, mergeCategoryDrafts } from './merge-drafts';

const cat = (id: string, over: Partial<Category> = {}): Category =>
  ({ id, name: id, color: '#111111', parentId: null, position: 0, ...over });

describe('mergeCategoryDrafts : une relecture pendant la saisie', () => {
  it('garde le nom en cours de frappe et prend la couleur changée ailleurs', () => {
    expect(mergeCategoryDrafts([cat('a')], [cat('a', { color: '#222222' })], [cat('a', { name: 'Achats' })]))
      .toEqual([cat('a', { name: 'Achats', color: '#222222' })]);
  });

  it('garde les brouillons et les suppressions en attente', () => {
    const server = [cat('a'), cat('b')];
    expect(mergeCategoryDrafts(server, [...server], [cat('a'), cat('temp-1')]).map((c) => c.id)).toEqual(['a', 'temp-1']);
  });

  it('ajoute une catégorie créée ailleurs : absente du brouillon, elle passerait pour supprimée', () => {
    expect(mergeCategoryDrafts([cat('a')], [cat('a'), cat('n')], [cat('a')]).map((c) => c.id)).toEqual(['a', 'n']);
  });

  it('retire une catégorie supprimée ailleurs', () => {
    expect(mergeCategoryDrafts([cat('a'), cat('b')], [cat('a')], [cat('a'), cat('b')]).map((c) => c.id)).toEqual(['a']);
  });
});

describe('adoptCreatedId : un second essai ne recrée pas ce qui est en base', () => {
  it('remplace le brouillon et le parent de ses enfants, sans doublon si la relecture l a déjà ajouté', () => {
    const drafts = [cat('temp-1'), cat('temp-2', { parentId: 'temp-1' }), cat('real')];
    expect(adoptCreatedId(drafts, 'temp-1', 'real').map((c) => [c.id, c.parentId])).toEqual([['real', null], ['temp-2', 'real']]);
  });
});
