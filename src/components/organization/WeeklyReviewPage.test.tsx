// @vitest-environment jsdom
// La revue de la semaine : la vraie page, les vrais dépôts de démo. Trancher,
// annuler, reprendre après être parti, enregistrer, relire.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { screen, waitFor, fireEvent, within } from '@testing-library/react';
import {
  renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID,
} from '@/test/org-ui-harness';
import type { OrgMember } from '@/modules/organizations';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({
    ...fakeAuth(),
    user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` },
  }),
}));

import WeeklyReviewPage from './WeeklyReviewPage';

const t = lazyT('orgAdmin');
let members: OrgMember[] = [];

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(async () => {
  resetOrgWorld();
  setViewport('desktop');
  members = await demoMembers();
});

const renderPage = () =>
  renderApp(<WeeklyReviewPage orgId={ORG_ID} members={members} currentUserId={session.userId} />, { route: '/entreprise/review' });

const report = () => screen.getByLabelText<HTMLTextAreaElement>(t.t('lot8Review.reportHint'));
const openRows = () =>
  [...document.querySelectorAll<HTMLElement>('[data-review-task]')].filter((li) =>
    within(li).queryByText(t.t('lot8Review.abandon')));

describe('Revue de la semaine', () => {
  it('abandonne sur place, l’écrit au compte rendu, garde le brouillon, puis annule', async () => {
    const first = renderPage();
    await waitFor(() => expect(openRows().length).toBeGreaterThan(0), { timeout: 4000 });
    const row = openRows()[0];
    const id = row.dataset.reviewTask!;
    fireEvent.click(within(row).getByText(t.t('lot8Review.abandon')));

    await waitFor(() => expect(report().value).toContain(t.t('lot8Review.abandoned')), { timeout: 4000 });

    // Parti, revenu : la décision est toujours là.
    first.unmount();
    renderPage();
    await waitFor(() => expect(report().value).toContain(t.t('lot8Review.abandoned')), { timeout: 4000 });
    const kept = document.querySelector<HTMLElement>(`[data-review-task="${id}"]`)!;
    fireEvent.click(within(kept).getByText(t.t('decisions.undo')));
    await waitFor(() => expect(report().value).not.toContain(t.t('lot8Review.abandoned')), { timeout: 4000 });
    await waitFor(() => expect(openRows().some((li) => li.dataset.reviewTask === id)).toBe(true), { timeout: 4000 });
  });

  it('enregistre le compte rendu retouché et le relit sur la même page', async () => {
    renderPage();
    await screen.findByLabelText(t.t('lot8Review.reportHint'), {}, { timeout: 4000 });
    fireEvent.change(report(), { target: { value: 'On gèle les contenus.' } });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.t('weeklyReview.save')) }));

    await screen.findByText(t.t('lot8Review.saved'), {}, { timeout: 4000 });
    const history = screen.getByRole('region', { name: t.t('weeklyReview.historyTitle') });
    await within(history).findByText('On gèle les contenus.', {}, { timeout: 4000 });
  });
});
