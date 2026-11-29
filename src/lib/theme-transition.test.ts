// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { runThemeTransition, tideKeyframes } from './theme-transition';

const vertices = (frame: string) => frame.slice('polygon('.length, -1).split(',');
const crestYs = (frame: string) =>
  vertices(frame)
    .slice(0, -2)
    .map((v) => parseFloat(v.trim().split(' ')[1]));

describe('tideKeyframes', () => {
  it('garde le même nombre de sommets à chaque image (sinon clip-path ne s’interpole pas)', () => {
    const counts = new Set(tideKeyframes().map((f) => vertices(f).length));
    expect(counts.size).toBe(1);
  });

  it('part entièrement sous l’écran et finit entièrement au-dessus', () => {
    const frames = tideKeyframes();
    expect(Math.min(...crestYs(frames[0]))).toBeGreaterThan(100);
    expect(Math.max(...crestYs(frames[frames.length - 1]))).toBeLessThan(0);
  });
});

describe('runThemeTransition', () => {
  it('applique le thème directement quand le navigateur n’a pas l’API View Transitions', () => {
    expect(typeof document.startViewTransition).not.toBe('function');
    const update = vi.fn();
    runThemeTransition(update);
    expect(update).toHaveBeenCalledOnce();
  });
});
