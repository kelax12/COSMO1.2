// @vitest-environment jsdom
// Le calendrier en pop-up s'ouvre par-dessus une fiche maison (`useModalA11y`)
// ou depuis une ligne cliquable : Échap ne ferme que lui, et rien de ce qu'on y
// fait n'ouvre la ligne.
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import { DatePicker } from './date-picker';

vi.mock('@/i18n/useT', () => ({ useT: () => ({ t: (k: string) => k, tp: (k: string) => k }) }));

const Host = ({ onClose, onRow, onChange }: { onClose: () => void; onRow: () => void; onChange: (d: string) => void }) => {
  const { ref, dialogProps } = useModalA11y<HTMLDivElement>({ open: true, onClose, label: 'fiche' });
  return <div ref={ref} {...dialogProps} onClick={onRow}><DatePicker id="d" value="2026-12-22" onChange={onChange} /></div>;
};

const setup = () => {
  const spies = { onClose: vi.fn(), onRow: vi.fn(), onChange: vi.fn() };
  render(<Host {...spies} />);
  fireEvent.click(document.getElementById('d')!);
  spies.onRow.mockClear();
  return spies;
};

describe('DatePopup', () => {
  it('Échap ferme le calendrier, pas la fiche ; un second Échap ferme la fiche', () => {
    const s = setup();
    expect(document.querySelector('[data-slot="dialog-content"]')).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull();
    expect(s.onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(s.onClose).toHaveBeenCalledOnce();
  });

  it('choisir un jour ferme et ne remonte pas à la ligne', () => {
    const s = setup();
    fireEvent.click(document.querySelector('td[data-day="2026-12-24"] button')!);
    expect(s.onChange).toHaveBeenCalledWith('2026-12-24');
    expect(s.onRow).not.toHaveBeenCalled();
    expect(screen.queryByText('datePicker.placeholder')).toBeNull();
  });
});
