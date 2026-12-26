// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import QuickEventSheet from './QuickEventSheet';

function mount(title = '') {
  const handlers = { onSubmit: vi.fn(), onMore: vi.fn(), onClose: vi.fn() };
  const { container } = render(
    <QuickEventSheet day="samedi 26 décembre" time="15:00 à 16:00" title={title} onTitle={vi.fn()} category="" onCategory={vi.fn()} categories={[]} {...handlers} />,
  );
  return { ...handlers, outside: container.firstElementChild as HTMLElement };
}

describe('QuickEventSheet', () => {
  it('ne se ferme pas au clic du doigt qui vient de l\'ouvrir', async () => {
    const { outside, onClose } = mount();
    fireEvent.click(outside);
    await new Promise((done) => setTimeout(done, 50));
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('se ferme sur un toucher commencé dehors', async () => {
    const { outside, onClose } = mount();
    fireEvent.pointerDown(outside);
    fireEvent.click(outside);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('demande un titre avant de créer', () => {
    const { onSubmit, onMore } = mount();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Créer' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Plus de détails' }));
    expect(onMore).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('crée avec Entrée', () => {
    const { onSubmit } = mount('Point client');
    fireEvent.submit(screen.getByRole('textbox').closest('form')!);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
