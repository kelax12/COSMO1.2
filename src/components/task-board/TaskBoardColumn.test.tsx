// @vitest-environment jsdom
// Saisie rapide d'une colonne : un échec d'enregistrement rend le texte tapé.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const create = vi.fn();
vi.mock('@/lib/repository.factory', () => ({
  getTasksRepository: () => ({ create }),
  getCategoriesRepository: () => ({ getAll: async () => [] }),
}));
vi.mock('@/lib/toast', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import TaskBoardColumn from './TaskBoardColumn';

describe('TaskBoardColumn', () => {
  it('rend la saisie quand la création échoue', async () => {
    create.mockRejectedValue(new Error('x'));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <TaskBoardColumn
          column={{ id: 'todo', label: 'À faire', dot: '', tasks: [], newTask: { status: 'todo' } }}
          showStatus={false} canDrag={() => false} onOpen={vi.fn()} onRequestMove={vi.fn()} onDropTask={vi.fn()}
        />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button'));
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Relire le bail' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input.value).toBe('');
    await waitFor(() => expect(input.value).toBe('Relire le bail'));
  });
});
