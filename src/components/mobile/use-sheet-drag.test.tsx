// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';

const start = vi.fn();
vi.mock('framer-motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('framer-motion')>()),
  useDragControls: () => ({ start }),
}));
const { useSheetDrag } = await import('./mobile-motion');

const Sheet = ({ content }: { content: number }) => {
  const { onPointerDown } = useSheetDrag(vi.fn());
  return (
    <div onPointerDown={onPointerDown}>
      <p>Tête</p>
      <input aria-label="Nom" />
      <div style={{ overflowY: 'auto' }} ref={(el) => {
        if (!el) return;
        Object.defineProperties(el, { scrollHeight: { value: content, configurable: true }, clientHeight: { value: 300, configurable: true } });
      }}><p>Ligne</p></div>
      {createPortal(<p>Par-dessus</p>, document.body)}
    </div>
  );
};

const drags = (text: string, content = 900) => {
  start.mockClear();
  const { unmount } = render(<Sheet content={content} />);
  fireEvent.pointerDown(text === 'Nom' ? screen.getByLabelText(text) : screen.getByText(text));
  unmount();
  return start.mock.calls.length > 0;
};

describe('useSheetDrag', () => {
  it('🔴 un geste parti d’une liste qui défile ne tire jamais la feuille', () => {
    expect(drags('Ligne')).toBe(false);
  });
  it('la tête la tire, une liste qui tient à l’écran aussi', () => {
    expect(drags('Tête')).toBe(true);
    expect(drags('Ligne', 300)).toBe(true);
  });
  it('ni un champ, ni une fenêtre ouverte par-dessus', () => {
    expect(drags('Nom')).toBe(false);
    expect(drags('Par-dessus')).toBe(false);
  });
});
