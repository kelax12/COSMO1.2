import { describe, expect, it } from 'vitest';
import type { Task } from '@/modules/tasks';
import { pickFocusTask } from './focus-task';

const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toLocaleDateString('en-CA');
};
const task = (id: string, patch: Partial<Task>) =>
  ({ id, name: id, completed: false, priority: 0, deadline: '', ...patch }) as Task;

describe('pickFocusTask', () => {
  it('prend la plus en retard, quelle que soit la priorité', () => {
    const picked = pickFocusTask([
      task('aujourdhui', { deadline: day(0), priority: 1 }),
      task('retard', { deadline: day(-3), priority: 5 }),
    ]);
    expect(picked?.id).toBe('retard');
  });

  it('à jour égal, prend la priorité 1 avant la 4, et avant l\'absence de priorité', () => {
    const picked = pickFocusTask([
      task('sans', { deadline: day(1) }),
      task('p4', { deadline: day(1), priority: 4 }),
      task('p1', { deadline: day(1), priority: 1 }),
    ]);
    expect(picked?.id).toBe('p1');
  });

  it('met une tâche datée avant une tâche sans date, et ignore les terminées', () => {
    expect(pickFocusTask([
      task('faite', { deadline: day(-9), completed: true }),
      task('sans-date', { priority: 1 }),
      task('plus-tard', { deadline: day(20) }),
    ])?.id).toBe('plus-tard');
    expect(pickFocusTask([task('faite', { completed: true })])).toBeNull();
    expect(pickFocusTask([])).toBeNull();
  });
});
