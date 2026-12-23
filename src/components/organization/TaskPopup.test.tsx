// @vitest-environment jsdom
// La pop-up d'un choix s'ouvre depuis deux familles de fenêtres : les fiches
// maison (`useModalA11y`) et les fenêtres Radix (tâche perso, objectifs). Dans
// les deux, elle prend le focus, le garde, et Échap ne ferme qu'elle.
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DateCalendarPanel } from '@/components/ui/date-picker';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import TaskProperty from './TaskProperty';

vi.mock('@/i18n/useT', () => ({ useT: () => ({ t: (k: string) => k, tp: (k: string) => k }) }));
afterEach(cleanup);

const Echeance = () => {
  const [open, setOpen] = useState(false);
  return (
    <TaskProperty popup label="Échéance" value="23 décembre" open={open} onToggle={() => setOpen(!open)}>
      {() => <DateCalendarPanel value="2026-12-23" onSelect={() => {}} />}
    </TaskProperty>
  );
};

const FenetreRadix = ({ onClose }: { onClose: () => void }) => (
  <Dialog open onOpenChange={onClose}>
    <DialogContent aria-describedby={undefined}><DialogTitle>Fiche</DialogTitle><Echeance /></DialogContent>
  </Dialog>
);

const FicheMaison = ({ onClose }: { onClose: () => void }) => {
  const { ref, dialogProps } = useModalA11y<HTMLDivElement>({ open: true, onClose, label: 'Fiche' });
  return <div onClick={onClose}><div ref={ref} {...dialogProps} onClick={(e) => e.stopPropagation()}><Echeance /></div></div>;
};

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 40)); });

describe.each([['fenêtre Radix', FenetreRadix], ['fiche maison', FicheMaison]])('TaskPopup dans une %s', (_nom, Hote) => {
  const ouvrir = async () => {
    const onClose = vi.fn();
    render(<Hote onClose={onClose} />);
    await tick();
    const ligne = screen.getByRole('button', { name: /échéance/i });
    act(() => { ligne.focus(); ligne.click(); });
    await tick();
    return { onClose, popup: screen.getByRole('dialog', { name: 'Échéance' }) };
  };

  it('prend le focus sur le jour choisi, où les flèches agissent', async () => {
    const { popup } = await ouvrir();
    expect(popup.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.closest('td')?.getAttribute('data-day')).toBe('2026-12-23');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    await tick();
    expect(document.activeElement?.closest('td')?.getAttribute('data-day')).toBe('2026-12-24');
  });

  it('Échap ne ferme que la pop-up et rend le focus à la ligne', async () => {
    const { onClose } = await ouvrir();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await tick();
    expect(screen.queryByRole('dialog', { name: 'Échéance' })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /échéance/i }));
  });
});
