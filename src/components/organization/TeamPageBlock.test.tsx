// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import TeamPageBlock from './TeamPageBlock';

const show = () => render(
  <>
    <TeamPageBlock id="tasks" icon={null} title="Tâches" count={3}><p>Rédiger</p></TeamPageBlock>
    <TeamPageBlock id="okr" icon={null} title="OKR" count={1}><p>Cap</p></TeamPageBlock>
  </>,
);
const button = (name: RegExp) => screen.getByRole('button', { name });

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('TeamPageBlock', () => {
  it('ouvert par défaut ; replié, il garde titre, nombre et bouton', () => {
    show();
    expect(button(/Tâches/).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button(/Tâches/));
    expect(button(/Tâches/).getAttribute('aria-expanded')).toBe('false');
    expect(button(/Tâches/).textContent).toBe('Tâches3');
    expect(screen.getByText('Rédiger').closest('[hidden]')).toBeTruthy();
    expect(screen.getByText('Cap').closest('[hidden]')).toBeNull();
  });

  it('retient le choix, et le rouvre', () => {
    show();
    fireEvent.click(button(/Tâches/));
    cleanup();
    show();
    expect(button(/Tâches/).getAttribute('aria-expanded')).toBe('false');
    expect(button(/OKR/).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button(/Tâches/));
    cleanup();
    show();
    expect(button(/Tâches/).getAttribute('aria-expanded')).toBe('true');
  });

  it.each(['{oups', '{"tasks":true}', '[1,null]'])('un stockage illisible (%s) laisse tout ouvert', (raw) => {
    localStorage.setItem('cosmo_team_page_collapsed', raw);
    show();
    expect(button(/Tâches/).getAttribute('aria-expanded')).toBe('true');
  });
});
