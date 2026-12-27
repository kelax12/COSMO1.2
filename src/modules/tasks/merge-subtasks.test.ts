import { describe, expect, it } from 'vitest';
import { mergeSubtasks } from './merge-subtasks';

const s = (id: string, completed = false, name = id) => ({ id, name, completed });

describe('mergeSubtasks', () => {
  it('deux personnes cochent deux éléments : les deux coches restent', () => {
    const base = [s('a'), s('b')];
    expect(mergeSubtasks(base, [s('a', true), s('b')], [s('a'), s('b', true)])).toEqual([s('a', true), s('b', true)]);
  });
  it('garde un ajout d en face et le mien', () => {
    expect(mergeSubtasks([s('a')], [s('a'), s('moi')], [s('a'), s('elle')])).toEqual([s('a'), s('moi'), s('elle')]);
  });
  it('respecte un retrait des deux côtés', () => {
    expect(mergeSubtasks([s('a'), s('b'), s('c')], [s('b'), s('c')], [s('a'), s('c')])).toEqual([s('c')]);
  });
  it('un élément que je viens de modifier survit à son retrait en face', () => {
    expect(mergeSubtasks([s('a')], [s('a', true)], [])).toEqual([s('a', true)]);
  });
  it('sans concurrence, rend exactement ma liste, ordre compris', () => {
    const base = [s('a'), s('b')];
    expect(mergeSubtasks(base, [s('b'), s('a')], base)).toEqual([s('b'), s('a')]);
  });
});
