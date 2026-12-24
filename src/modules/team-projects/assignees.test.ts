import { describe, expect, it } from 'vitest';
import { applyAssigneeChange, assigneeChange } from './assignees';

describe('assignés par écart', () => {
  it('deux personnes en même temps : aucune n’efface l’autre', () => {
    const vu = ['a'];
    const premiere = applyAssigneeChange(vu, assigneeChange(vu, ['a', 'b']));
    expect(applyAssigneeChange(premiere, assigneeChange(vu, ['a', 'c']))).toEqual(['a', 'b', 'c']);
  });
  it('un retrait et un ajout simultanés tiennent tous les deux', () => {
    const vu = ['a', 'b'];
    const premiere = applyAssigneeChange(vu, assigneeChange(vu, ['b']));
    expect(applyAssigneeChange(premiere, assigneeChange(vu, ['a', 'b', 'c']))).toEqual(['b', 'c']);
  });
  it('l’écart inverse annule, rejouer ne double rien', () => {
    const avant = ['a', 'b'];
    const apres = applyAssigneeChange(avant, assigneeChange(avant, ['c']));
    expect(apres).toEqual(['c']);
    expect(applyAssigneeChange(apres, assigneeChange(['c'], avant)).sort()).toEqual(avant);
    expect(applyAssigneeChange(apres, { add: ['c'], remove: [] })).toEqual(['c']);
  });
});
