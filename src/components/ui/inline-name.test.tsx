// @vitest-environment jsdom
// Le nom s'écrit sur place, et la ligne s'ouvre partout sauf sur ses contrôles.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRowOpen } from '@/hooks/use-row-open';
import { InlineName } from './inline-name';

afterEach(cleanup);

const onSave = vi.fn();
const onOpen = vi.fn();
const Row = () => {
  const row = useRowOpen(onOpen);
  return (
    <table><tbody>
      <tr {...row}>
        <td data-testid="nom"><InlineName value="Budget" triggerLabel="Renommer Budget" inputLabel="Nom" onSave={onSave} /></td>
        <td data-testid="vide" />
      </tr>
    </tbody></table>
  );
};
const setup = () => { onSave.mockReset(); onOpen.mockReset(); render(<Row />); };
const edit = (value: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Renommer Budget' }));
  const input = screen.getByRole('textbox', { name: 'Nom' });
  fireEvent.change(input, { target: { value } });
  return input;
};

describe('InlineName', () => {
  it('Entrée enregistre une seule fois, sans ouvrir la fiche ni de fenêtre', () => {
    setup();
    const input = edit('  Budget 2027 ');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSave.mock.calls).toEqual([['Budget 2027']]);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('un clic ailleurs enregistre, Échap annule, vide ou inchangé n\'écrit rien', () => {
    setup();
    fireEvent.blur(edit('Budget révisé'));
    expect(onSave.mock.calls).toEqual([['Budget révisé']]);
    fireEvent.keyDown(edit('Perdu'), { key: 'Escape' });
    fireEvent.blur(edit('   '));
    fireEvent.blur(edit('Budget'));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});

describe('useRowOpen', () => {
  it('ouvre depuis l\'espace vide de toute cellule, pas depuis un contrôle', () => {
    setup();
    fireEvent.click(screen.getByTestId('vide'));
    fireEvent.click(screen.getByTestId('nom'));
    expect(onOpen).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Renommer Budget' }));
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it('le clic qui termine un renommage n\'ouvre pas la fiche, le suivant oui', () => {
    setup();
    const input = edit('Budget révisé');
    const empty = screen.getByTestId('vide');
    fireEvent.pointerDown(empty);
    fireEvent.blur(input);
    fireEvent.click(empty);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.pointerDown(empty);
    fireEvent.click(empty);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
