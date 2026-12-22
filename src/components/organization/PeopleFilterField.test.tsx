// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { useState } from 'react';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderApp, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth } from '@/test/org-ui-harness';
import type { OrgMember } from '@/modules/organizations';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => fakeAuth(),
}));

import PeopleFilterField from './PeopleFilterField';

const pf = lazyT('portfolio');
let members: OrgMember[] = [];

beforeAll(warmDemoCaches);
beforeEach(async () => { resetOrgWorld(); members = await demoMembers(); });

const Harness = ({ onPick }: { onPick: (ids: string[]) => void }) => {
  const [value, setValue] = useState<string[]>([]);
  return (
    <>
      <PeopleFilterField members={members} value={value} currentUserId={session.userId} label="Personne"
        onChange={(ids) => { setValue(ids); onPick(ids); }} />
      <button type="button">dehors</button>
    </>
  );
};
const setup = () => {
  const onPick = vi.fn();
  renderApp(<Harness onPick={onPick} />, { route: '/' });
  return { onPick, field: screen.getByRole('combobox', { name: 'Personne' }) };
};
const list = () => screen.queryByRole('group', { name: 'Personne' });
const others = () => members.filter((m) => m.userId !== session.userId);

describe('PeopleFilterField', () => {
  it('ne liste personne avant le clic, puis garde plusieurs choix dans le champ et en retire un d’un clic', () => {
    const { onPick, field } = setup();
    const [a, b] = others();
    expect(list()).toBeNull();
    fireEvent.click(field);
    fireEvent.click(within(list()!).getByRole('button', { name: new RegExp(a.displayName) }));
    fireEvent.click(within(list()!).getByRole('button', { name: new RegExp(b.displayName) }));
    expect(onPick).toHaveBeenLastCalledWith([a.userId, b.userId]);
    fireEvent.click(screen.getByRole('button', { name: pf.t('lot7Tasks.removePerson', { name: a.displayName }) }));
    expect(onPick).toHaveBeenLastCalledWith([b.userId]);
  });

  it('cherche dans le champ même, sans second champ de recherche', () => {
    const { field } = setup();
    const [a, b] = others();
    fireEvent.change(field, { target: { value: a.displayName } });
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(within(list()!).getByRole('button', { name: new RegExp(a.displayName) })).toBeTruthy();
    expect(within(list()!).queryByRole('button', { name: new RegExp(b.displayName) })).toBeNull();
  });

  it('Échap ferme la liste sans toucher au choix ni atteindre la feuille qui l’accueille', () => {
    const { onPick, field } = setup();
    const outer = vi.fn();
    document.addEventListener('keydown', outer, true);
    fireEvent.click(field);
    fireEvent.click(within(list()!).getAllByRole('button')[0]);
    fireEvent.keyDown(document.activeElement ?? field, { key: 'Escape' });
    document.removeEventListener('keydown', outer, true);
    expect(list()).toBeNull();
    expect(outer).not.toHaveBeenCalled();
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(field);
  });

  it('se ferme au clic dehors et se parcourt aux flèches', () => {
    const { field } = setup();
    field.focus();
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    const rows = within(list()!).getAllByRole('button');
    expect(document.activeElement).toBe(rows[0]);
    fireEvent.keyDown(rows[0], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(field);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'dehors' }));
    expect(list()).toBeNull();
  });
});
