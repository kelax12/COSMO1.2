// @vitest-environment jsdom
// Tâche reçue : le propriétaire est nommé, et seul lui peut ajouter quelqu'un.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import CreateTaskShareField from './CreateTaskShareField';

afterEach(cleanup);

const show = (isTaskOwner: boolean) =>
  render(
    <CreateTaskShareField
      {...({
        isTaskOwner,
        task: { userId: 'marie' },
        collaborators: ['marie', 'jean'],
        displayInfo: (id: string) => ({ name: id === 'marie' ? 'Marie' : 'Jean' }),
      } as unknown as ComponentProps<typeof CreateTaskShareField>)}
    />,
  );

describe('CreateTaskShareField', () => {
  it('tâche reçue : nomme le propriétaire, sans « Ajouter »', () => {
    show(false);
    expect(screen.getByText('Marie (Propriétaire), Jean')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull();
  });

  it('ma tâche : les noms seuls, avec « Ajouter »', () => {
    show(true);
    expect(screen.getByText('Marie, Jean')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeTruthy();
  });
});
