// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { ModulesMenu } from './ModulesMenu';

const monter = () => {
  const onDemo = vi.fn();
  render(<ul><ModulesMenu href="#features" label="Menu modules" current={false} linkClassName="" onDemo={onDemo} /></ul>);
  return { onDemo, lien: screen.getByRole('link', { name: 'Menu modules' }) };
};

describe('ModulesMenu', () => {
  afterEach(cleanup);

  it('s’ouvre au focus et Échap le ferme en rendant le focus au lien', () => {
    const { lien } = monter();
    expect(lien.getAttribute('aria-expanded')).toBe('false');
    const okr = document.querySelector<HTMLElement>('a[href="#module-okr"]')!;
    act(() => okr.focus());
    expect(lien.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(lien.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(lien);
  });

  it('se ferme au choix d’un module, et propose la démo', () => {
    const { lien, onDemo } = monter();
    fireEvent.mouseEnter(lien.closest('li')!);
    expect(lien.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelectorAll('a[href^="#module-"]')).toHaveLength(5);
    fireEvent.click(document.querySelector('a[href="#module-stats"]')!);
    expect(lien.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(document.querySelector('button')!);
    expect(onDemo).toHaveBeenCalledOnce();
  });
});
