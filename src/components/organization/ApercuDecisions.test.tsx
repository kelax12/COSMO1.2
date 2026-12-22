// @vitest-environment jsdom
// « À décider » : le vrai bloc, les vrais dépôts de démo, seule la session est
// simulée. Ce que la personne voit : la liste, une action faite, son annulation,
// un refus du serveur et la version mobile.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import {
  renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID,
} from '@/test/org-ui-harness';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import type { OrgMember } from '@/modules/organizations';
import { TEAM_TASKS_STORAGE_KEY } from '@/modules/team-projects/constants';
import type { TeamTask } from '@/modules/team-projects';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({
    ...fakeAuth(),
    user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` },
  }),
}));

import ApercuDecisions from './ApercuDecisions';
import { resetSettledDecisions } from './apercu-decisions.hooks';

const t = lazyT('orgAdmin');
let members: OrgMember[] = [];

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(async () => {
  resetOrgWorld();
  resetSettledDecisions();
  setViewport('desktop');
  members = await demoMembers();
});
afterEach(() => { vi.restoreAllMocks(); });

const renderBlock = () =>
  renderApp(<ApercuDecisions orgId={ORG_ID} currentUserId={session.userId} members={members} onOpenTask={() => {}} />, { route: '/entreprise' });

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-decision]')];
const firstReview = async () => {
  await waitFor(() => expect(document.querySelector('[data-decision="review"]')).not.toBeNull());
  return document.querySelector<HTMLElement>('[data-decision="review"]')!;
};
const nameIn = (row: HTMLElement) => row.querySelector('button span')!.textContent!;
const stored = (name: string) =>
  (JSON.parse(localStorage.getItem(TEAM_TASKS_STORAGE_KEY) ?? '[]') as TeamTask[]).find((x) => x.name === name)!;

describe('À décider', () => {
  it('valide sur place, retire la ligne, l’annonce, et « Annuler » la remet', async () => {
    renderBlock();
    const name = nameIn(await firstReview());
    fireEvent.click(screen.getByRole('button', { name: t.t('decisions.aria.approve', { name }) }));

    await screen.findByText(t.t('decisions.done.approved', { name }));
    expect(screen.queryByRole('button', { name: t.t('decisions.aria.approve', { name }) })).toBeNull();
    expect(stored(name).status).toBe('done');

    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.t('decisions.undo')) }));
    await screen.findByText(t.t('decisions.undone'));
    expect(stored(name).status).toBe('review');
    await screen.findByRole('button', { name: t.t('decisions.aria.approve', { name }) }, { timeout: 4000 });
  });

  it('remet la ligne quand le serveur refuse', async () => {
    renderBlock();
    const name = nameIn(await firstReview());
    vi.spyOn(LocalStorageTeamProjectsRepository.prototype, 'updateTask').mockRejectedValue(new Error('refus'));
    fireEvent.click(screen.getByRole('button', { name: t.t('decisions.aria.approve', { name }) }));

    await screen.findByText(t.t('decisions.failed'));
    expect(screen.getByRole('button', { name: t.t('decisions.aria.approve', { name }) })).toBeTruthy();
  });

  it('sur mobile, une décision à la fois, avec sa position', async () => {
    setViewport('mobile');
    renderBlock();
    await firstReview().catch(() => {});
    await waitFor(() => expect(rows()).toHaveLength(1));
    const first = rows()[0].textContent;
    const previous = await screen.findByRole('button', { name: t.t('decisions.previous') });
    expect((previous as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: t.t('decisions.next') }));
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).not.toBe(first);
    expect(screen.getByText(new RegExp('^2 '))).toBeTruthy();
  });
});
