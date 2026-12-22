// @vitest-environment jsdom
// Le tableau des tâches laissait un grand vide sous les premières lignes : la
// liste suivait la fenêtre, alors que c'est le `<main>` qui défile. Ici le
// défileur est un vrai conteneur, avec des hauteurs posées à la main (jsdom n'en a pas).
import { useRef } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScrollVirtualizer } from './use-scroll-virtualizer';

const ROW = 47;
const VIEW = 600;

const List = ({ count }: { count: number }) => {
  const ref = useRef<HTMLDivElement>(null);
  const { items, measureElement, padTop, padBottom } = useScrollVirtualizer({
    ref, count, estimateSize: () => ROW, getItemKey: (i) => i, overscan: 4,
  });
  return (
    <div ref={ref} data-pad-top={padTop} data-pad-bottom={padBottom} data-list="">
      {items.map((item) => <p key={item.key} ref={measureElement} data-index={item.index}>{item.index}</p>)}
    </div>
  );
};
const App = ({ count }: { count: number }) => (
  <main style={{ overflowY: 'auto' }}><section><List count={count} /></section></main>
);

const main = () => document.querySelector('main')!;
const list = () => document.querySelector<HTMLElement>('[data-list]')!;
const shown = () => [...document.querySelectorAll('p')].map((p) => Number(p.textContent));
const pad = (side: 'Top' | 'Bottom') => Number(list().dataset[`pad${side}`]);
/** Hauteur totale tenue par la liste : lignes montées + espaceurs. */
const height = () => pad('Top') + shown().length * ROW + pad('Bottom');
const scrollTo = (top: number) => act(() => { main().scrollTop = top; fireEvent.scroll(main()); });

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'MAIN' ? VIEW : ROW;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return { top: this.tagName === 'MAIN' ? 0 : -main().scrollTop } as DOMRect;
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('useScrollVirtualizer, dans un conteneur qui défile', () => {
  it('monte la fin de la liste quand on y arrive, sans espaceur sous la dernière ligne', () => {
    render(<App count={50} />);
    expect(shown()[0]).toBe(0);
    expect(shown().length).toBeLessThan(50);
    expect(height()).toBe(50 * ROW);

    scrollTo(50 * ROW - VIEW);
    expect(shown().slice(-1)[0]).toBe(49);
    expect(pad('Bottom')).toBe(0);
    expect(height()).toBe(50 * ROW);
  });

  it('rend sa hauteur quand la liste raccourcit (filtre, groupe replié) puis se rallonge', () => {
    const { rerender } = render(<App count={70} />);
    scrollTo(70 * ROW - VIEW);

    rerender(<App count={8} />);
    scrollTo(0);
    expect(shown()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(height()).toBe(8 * ROW);

    rerender(<App count={45} />);
    expect(height()).toBe(45 * ROW);
    scrollTo(45 * ROW - VIEW);
    expect(shown().slice(-1)[0]).toBe(44);
    expect(pad('Bottom')).toBe(0);
  });
});
