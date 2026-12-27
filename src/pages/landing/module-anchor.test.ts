import { describe, it, expect } from 'vitest';
import { deckProgress, moduleIndexOf, type ModuleId } from './module-anchor';

const IDS: ModuleId[] = ['tasks', 'agenda', 'okr', 'habits', 'stats'];

describe('ancres de modules', () => {
  it('trouve le rang du module visé, et ignore les autres ancres', () => {
    expect(moduleIndexOf('#module-okr', IDS)).toBe(2);
    expect(moduleIndexOf('#features', IDS)).toBeNull();
    expect(moduleIndexOf('', IDS)).toBeNull();
  });

  it('vise chaque panneau une fois posé, avant la transition suivante, sans désépingler', () => {
    const duration = 4.85;
    expect(deckProgress(0, duration)).toBe(0);
    for (const i of [1, 2, 3]) {
      const position = deckProgress(i, duration) * duration;
      expect(position).toBeGreaterThan(i + 0.85);
      expect(position).toBeLessThan(i + 1);
    }
    expect(deckProgress(4, duration)).toBeLessThan(1);
  });
});
