// @vitest-environment jsdom
// ═══════════════════════════════════════════════════════════════════
// Page OKR (vague 15.2, TST-02)
//
// La vraie page, les vrais hooks React Query, le dépôt de démo
// (`cosmo-okrs-v5`) : seule la session est simulée. Vérifie ce que voit la
// personne : les objectifs et leurs résultats clés, l'état vide, l'avancement
// d'un résultat clé (saisie, clôture à la cible), la création d'un
// objectif et sa suppression avec annulation.
// ═══════════════════════════════════════════════════════════════════
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { screen, within, waitFor, fireEvent } from '@testing-library/react';
import {
  renderApp, setViewport, resetDemoWorld, warmDemoCaches, lazyT, fakeAuth, fakeBilling,
} from '@/test/tasks-ui-harness';
import { OKRS_STORAGE_KEY } from '@/modules/okrs/constants';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => fakeAuth(),
}));
vi.mock('@/modules/billing/billing.context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/billing/billing.context')>()),
  useBilling: () => fakeBilling(),
}));

import OKRPage from './OKRPage';

const okr = lazyT('okr');

interface StoredKeyResult { id: string; title: string; currentValue: number; targetValue: number; completed: boolean }
interface StoredOkr { id: string; title: string; completed: boolean; keyResults: StoredKeyResult[] }

const storedOkrs = () => JSON.parse(localStorage.getItem(OKRS_STORAGE_KEY) ?? '[]') as StoredOkr[];
const storedKr = (id: string) => storedOkrs().flatMap((o) => o.keyResults).find((k) => k.id === id);

beforeAll(async () => {
  // Le panneau est chargé à la demande : compilé ici, il ne mange pas le délai des `findBy`.
  await Promise.all([warmDemoCaches(), import('./okr/OKRBoard')]);
});

beforeEach(() => {
  resetDemoWorld();
  localStorage.setItem('cosmo_tutorial_seen_okr_desktop', '1');
  localStorage.setItem('cosmo_tutorial_seen_okr_mobile', '1');
  setViewport('desktop');
});

const KR_TITLE = 'Terminer 8 semaines sans tâche en retard';
const OBJECTIVE = 'Améliorer ma productivité Q2 2026';

/** Aucun objectif n'est ouvert à l'arrivée : choisir celui qui porte `KR_TITLE`. */
async function openObjective(title = OBJECTIVE): Promise<void> {
  const list = await screen.findByRole('navigation', { name: okr.t('page.titleShort') });
  fireEvent.click(await within(list).findByRole('button', { name: new RegExp(`^${title}`) }));
  await screen.findByRole('heading', { level: 2, name: title });
}

describe('OKRPage, rendu des données', () => {
  it('montre les objectifs en cours et leurs résultats clés', async () => {
    renderApp(<OKRPage />, { route: '/okr' });
    await openObjective();

    // Le titre figure dans la liste et dans le détail.
    expect((await screen.findAllByText('Améliorer ma productivité Q2 2026')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(KR_TITLE).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Compléter 90 tâches').length).toBeGreaterThan(0);
  });

  it('dit « aucun OKR » et propose d’en créer un quand il n’y en a pas', async () => {
    localStorage.setItem(OKRS_STORAGE_KEY, '[]');
    renderApp(<OKRPage />, { route: '/okr' });

    expect(await screen.findByText(okr.t('page.empty.allTitle'))).toBeTruthy();
    expect(screen.getByRole('button', { name: okr.t('page.createOkr') })).toBeTruthy();
  });
});

describe('OKRPage, avancement d’un résultat clé', () => {
  const field = async () =>
    screen.findByRole('spinbutton', { name: okr.t('card.progressOf', { title: KR_TITLE, target: 8 }) }) as Promise<HTMLInputElement>;

  it('n’écrit la saisie qu’en quittant le champ, et marque atteint à la cible', async () => {
    renderApp(<OKRPage />, { route: '/okr' });
    await openObjective();
    const input = await field();
    const before = storedKr('kr-2')!.currentValue;

    fireEvent.change(input, { target: { value: '8' } });
    expect(storedKr('kr-2')!.currentValue).toBe(before);

    fireEvent.blur(input);
    await waitFor(() => expect(storedKr('kr-2')!.completed).toBe(true));
    expect(storedKr('kr-2')!.currentValue).toBe(8);
  });

  it('valide sur Entrée, abandonne sur Échap ou sur un champ vidé', async () => {
    renderApp(<OKRPage />, { route: '/okr' });
    await openObjective();
    const input = await field();
    const before = storedKr('kr-2')!.currentValue;

    fireEvent.change(input, { target: { value: '1' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe(String(before));

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input.value).toBe(String(before));
    expect(storedKr('kr-2')!.currentValue).toBe(before);

    input.focus();
    fireEvent.change(input, { target: { value: '2' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(storedKr('kr-2')!.currentValue).toBe(2));
  });

  it('propose l’agenda et la to-do, rien d’autre', async () => {
    renderApp(<OKRPage />, { route: '/okr' });
    await openObjective();
    await field();

    fireEvent.keyDown(screen.getByRole('button', { name: okr.t('card.krActions', { title: KR_TITLE }) }), { key: 'Enter' });
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((i) => i.textContent)).toEqual([okr.t('board.addToAgenda'), okr.t('board.addToTodo')]);
  });
});

describe('OKRPage, liste et détail', () => {
  it('ouvre à droite l’objectif choisi à gauche, lui seul', async () => {
    renderApp(<OKRPage />, { route: '/okr' });

    await openObjective();
    expect(screen.getByText(KR_TITLE)).toBeTruthy();

    await openObjective('Lancer mon projet');
    expect(screen.getByText('Atteindre 20 premiers utilisateurs')).toBeTruthy();
    expect(screen.queryByText(KR_TITLE)).toBeNull();
  });

  it('n’ouvre aucun objectif à l’arrivée, et masque le détail quand on reclique', async () => {
    renderApp(<OKRPage />, { route: '/okr' });
    const list = await screen.findByRole('navigation', { name: okr.t('page.titleShort') });
    const item = await within(list).findByRole('button', { name: new RegExp(`^${OBJECTIVE}`) });
    expect(screen.queryByRole('heading', { level: 2, name: OBJECTIVE })).toBeNull();
    expect(screen.queryByRole('spinbutton')).toBeNull();

    await openObjective();
    fireEvent.click(item);
    await waitFor(() => expect(screen.queryByRole('heading', { level: 2, name: OBJECTIVE })).toBeNull());
    expect(screen.queryByRole('spinbutton')).toBeNull();
  });

  it('modifie ou supprime depuis le menu de la ligne, sans ouvrir le détail', async () => {
    renderApp(<OKRPage />, { route: '/okr' });
    const menu = await screen.findByRole('button', { name: okr.t('card.krActions', { title: OBJECTIVE }) });

    fireEvent.keyDown(menu, { key: 'Enter' });
    expect(await screen.findByRole('menuitem', { name: okr.t('card.editObjective') })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: okr.t('card.deleteObjective') }));

    expect(await screen.findByRole('alertdialog')).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: OBJECTIVE })).toBeNull();
  });

  it('garde les cartes sur téléphone', async () => {
    setViewport('mobile');
    renderApp(<OKRPage />, { route: '/okr' });
    // Seule la première carte est ouverte à l'arrivée ; les autres se déplient au toucher.
    const head = await screen.findByRole('button', { name: new RegExp(OBJECTIVE) });
    expect(screen.queryByRole('navigation', { name: okr.t('page.titleShort') })).toBeNull();
    if (head.getAttribute('aria-expanded') !== 'true') fireEvent.click(head);
    expect(screen.getAllByText(KR_TITLE).length).toBeGreaterThan(0);

    const value = () => storedOkrs().flatMap((o) => o.keyResults).find((kr) => kr.title === KR_TITLE)?.currentValue ?? 0;
    const avant = value();
    fireEvent.click(screen.getByRole('button', { name: okr.t('card.increase', { title: KR_TITLE }) }));
    await waitFor(() => expect(value()).toBe(avant + 1));
  });
});

describe('OKRPage, création et suppression', () => {
  it('ouvre le formulaire de création au clic sur « Nouvel objectif »', async () => {
    renderApp(<OKRPage />, { route: '/okr' });
    await openObjective();

    fireEvent.click(screen.getByRole('button', { name: okr.t('page.createObjective') }));

    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('crée un objectif avec un résultat clé : le bouton reste grisé tant qu’il manque le titre, un résultat clé ou l’échéance', async () => {
    renderApp(<OKRPage />, { route: '/okr' });
    await openObjective();
    const avant = storedOkrs().length;

    fireEvent.click(screen.getByRole('button', { name: okr.t('page.createObjective') }));
    const dialog = await screen.findByRole('dialog');
    // Deux boutons « Créer » coexistent dans le DOM (barre mobile et pied de la feuille) : on les
    // suit tous, et c'est celui du pied qu'on clique.
    // Le bouton du pied porte `disabled`, celui de la barre mobile `aria-disabled`.
    const off = (b: HTMLButtonElement) => b.disabled || b.getAttribute('aria-disabled') === 'true';
    const creates = () => within(dialog).getAllByRole('button', { name: okr.t('modal.create') }) as HTMLButtonElement[];
    expect(creates().length).toBeGreaterThan(0);
    expect(creates().every(off)).toBe(true);

    fireEvent.change(within(dialog).getByLabelText(okr.t('modal.objective')), { target: { value: 'Courir un semi-marathon' } });
    expect(creates().every(off)).toBe(true);

    fireEvent.change(within(dialog).getAllByPlaceholderText(okr.t('modal.keyResultPlaceholder'))[0], { target: { value: 'Courir 3 fois par semaine' } });
    // Ni échéance ni catégorie pré-remplies : l'échéance se choisit.
    expect(creates().every(off)).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: /^Échéance/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Demain' }));
    expect(creates().every((b) => !off(b))).toBe(true);
    fireEvent.change(within(dialog).getAllByLabelText(okr.t('modal.target'))[0], { target: { value: '36' } });
    fireEvent.click(creates()[creates().length - 1]);

    await waitFor(() => expect(storedOkrs().length).toBe(avant + 1));
    const cree = storedOkrs().find((o) => o.title === 'Courir un semi-marathon')!;
    expect(cree.keyResults.map((k) => k.title)).toEqual(['Courir 3 fois par semaine']);
    expect(cree.keyResults[0].targetValue).toBe(36);
    expect(cree.keyResults[0].currentValue).toBe(0);
    // Le nouvel objectif s'ouvre à droite.
    expect(await screen.findByRole('heading', { level: 2, name: 'Courir un semi-marathon' })).toBeTruthy();
  });

  it('supprime un objectif après confirmation', async () => {
    renderApp(<OKRPage />, { route: '/okr' });
    await openObjective();

    fireEvent.keyDown(await screen.findByRole('button', { name: okr.t('card.objectiveActions') }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: okr.t('card.deleteObjective') }));

    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirm).getAllByRole('button').find((b) => /supprimer/i.test(b.textContent ?? ''))!);

    await waitFor(() => expect(storedOkrs().some((o) => o.title === OBJECTIVE)).toBe(false));
  });
});
