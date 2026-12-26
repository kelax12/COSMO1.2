// @vitest-environment jsdom
import { useRef } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePullToRefresh } from './usePullToRefresh';

function Host() {
  const ref = useRef<HTMLDivElement>(null);
  const indicator = usePullToRefresh(ref, true);
  return <div ref={ref} data-testid="page">{indicator}</div>;
}

/** Rend `true` si la page a gardé le geste pour elle (`preventDefault`). */
function drag(points: [number, number][]) {
  const page = screen.getByTestId('page');
  const [first, ...rest] = points;
  fireEvent.touchStart(page, { touches: [{ clientX: first[0], clientY: first[1] }] });
  // `fireEvent` rend `false` quand l'événement a été annulé.
  return rest.map(([clientX, clientY]) => !fireEvent.touchMove(page, { touches: [{ clientX, clientY }] })).some(Boolean);
}

describe('usePullToRefresh, partage du geste avec les rangées horizontales', () => {
  const mount = () => render(<QueryClientProvider client={new QueryClient()}><Host /></QueryClientProvider>);

  it('laisse un glissé de côté à la rangée, même quand le doigt descend', () => {
    mount();
    expect(drag([[300, 100], [290, 104], [240, 130], [200, 180]])).toBe(false);
  });

  it('garde un glissé vers le bas, même s\'il dévie ensuite', () => {
    mount();
    expect(drag([[300, 100], [301, 112], [330, 160]])).toBe(true);
  });
});
