// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { stepBy, useSwipePeriod } from './useSwipePeriod';

vi.mock('@/components/mobile/mobile-motion', () => ({ haptic: vi.fn(), prefersReducedMotion: () => true }));

const Grid = ({ onStep }: { onStep: (direction: 1 | -1) => void }) => {
  const ref = useSwipePeriod(true, onStep);
  return <div ref={ref} data-testid="shell"><div /></div>;
};

function swipe(points: [x: number, y: number, at: number][]) {
  const onStep = vi.fn();
  const shell = render(<Grid onStep={onStep} />).container.firstElementChild!;
  points.forEach(([clientX, clientY, at], i) => {
    const event = new Event(i === 0 ? 'touchstart' : 'touchmove', { bubbles: true });
    Object.defineProperties(event, { touches: { value: [{ clientX, clientY }] }, timeStamp: { value: at } });
    shell.dispatchEvent(event);
  });
  const end = new Event('touchend', { bubbles: true });
  Object.defineProperty(end, 'timeStamp', { value: points[points.length - 1][2] + 10 });
  shell.dispatchEvent(end);
  return onStep;
}

describe('stepBy', () => {
  const day = new Date(2026, 11, 31);
  const calendar = () => { const api = { next: vi.fn(), prev: vi.fn() }; return { api, ref: { current: { getApi: () => api } } as never }; };
  it('un jour en vue Jour, deux en vue 2 jours, un mois en vue Mois', () => {
    const select = vi.fn(); const { api, ref } = calendar();
    stepBy('timeGridDay', day, select, ref)(1);
    expect(select).toHaveBeenLastCalledWith(new Date(2027, 0, 1));
    stepBy('timeGrid2Day', day, select, ref)(-1);
    expect(select).toHaveBeenLastCalledWith(new Date(2026, 11, 29));
    stepBy('dayGridMonth', day, select, ref)(-1);
    expect(select).toHaveBeenCalledTimes(2);
    expect(api.prev).toHaveBeenCalledOnce();
  });
});

describe('useSwipePeriod', () => {
  it('vers la gauche : le jour suivant ; vers la droite : le précédent', () => {
    expect(swipe([[300, 200, 0], [270, 202, 40], [180, 204, 300]])).toHaveBeenCalledExactlyOnceWith(1);
    expect(swipe([[100, 200, 0], [130, 202, 40], [220, 204, 300]])).toHaveBeenCalledExactlyOnceWith(-1);
  });
  it('un défilement vertical ne change pas de jour', () => {
    expect(swipe([[300, 200, 0], [295, 240, 40], [150, 400, 200]])).not.toHaveBeenCalled();
  });
  it('🔴 un doigt posé puis déplacé tient un événement : le jour ne bouge pas', () => {
    expect(swipe([[300, 200, 0], [270, 200, 400], [120, 200, 700]])).not.toHaveBeenCalled();
  });
  it('trop court et lent : la grille revient', () => {
    expect(swipe([[300, 200, 0], [280, 200, 100], [260, 200, 600]])).not.toHaveBeenCalled();
  });
});
