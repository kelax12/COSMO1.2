// @vitest-environment jsdom
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import { Dialog, DialogContent, DialogTitle } from './dialog';

function Choice({ onClose }: { onClose: () => void }) {
  const { ref, dialogProps } = useModalA11y({ open: true, onClose, label: 'Répéter' });
  return <div ref={ref} {...dialogProps}><button type="button">Jamais</button></div>;
}

/** La fiche de tâche du téléphone : un `Dialog` Radix, une feuille maison dedans. */
function Fiche() {
  const [open, setOpen] = useState(true);
  const [choosing, setChoosing] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Fiche</DialogTitle>
        <button type="button" onClick={() => setChoosing(true)}>Choisir</button>
        {choosing && <Choice onClose={() => setChoosing(false)} />}
      </DialogContent>
    </Dialog>
  );
}

const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

describe('Échap, une surface à la fois', () => {
  it('🔴 ferme le choix ouvert par-dessus, puis la fiche', () => {
    render(<Fiche />);
    // Ouvert APRÈS la fiche : Radix écoute déjà Échap, et passe le premier.
    fireEvent.click(screen.getByRole('button', { name: 'Choisir' }));
    expect(screen.getByRole('dialog', { name: 'Répéter' })).toBeTruthy();
    escape();
    expect(screen.queryByRole('dialog', { name: 'Répéter' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Fiche' })).toBeTruthy();
    escape();
    expect(screen.queryByRole('dialog', { name: 'Fiche' })).toBeNull();
  });
});
