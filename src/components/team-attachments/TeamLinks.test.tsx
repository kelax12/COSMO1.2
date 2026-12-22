// @vitest-environment jsdom
// Le bloc « Liens » sur les vrais dépôts de démo : lire, ajouter, refuser, retirer, annuler.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderApp, resetOrgWorld, warmDemoCaches, lazyT, session, fakeAuth, ORG_ID, MEMBER_ID } from '@/test/org-ui-harness';
import { TEAM_LINKS_STORAGE_KEY } from '@/modules/team-attachments/constants';
import { LocalStorageTeamLinksRepository } from '@/modules/team-attachments/local.repository';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { ensureNamespaces } from '@/i18n/catalog';
import { makeApiError } from '@/lib/normalizeApiError';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import TeamLinks from './TeamLinks';

const { t } = lazyT('teamLinks');
const P1 = 'tproj-1';
const Repo = LocalStorageTeamLinksRepository.prototype;
const stored = () => JSON.parse(localStorage.getItem(TEAM_LINKS_STORAGE_KEY) ?? '[]') as { id: string; url: string; title: string | null }[];
const show = (props: { projectId?: string; taskId?: string } = {}) => renderApp(<TeamLinks orgId={ORG_ID} projectId={P1} {...props} />);
const block = () => screen.findByRole('region', { name: new RegExp(`^${t('title')}`) });
const addButton = () => screen.findByRole('button', { name: t('add') });
const openForm = async () => {
  fireEvent.click(await addButton());
  return screen.getByRole('textbox', { name: t('urlLabel') });
};
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const enter = (el: HTMLElement) => fireEvent.keyDown(el, { key: 'Enter' });

beforeAll(async () => { await warmDemoCaches(); await ensureNamespaces(['teamLinks'], 'fr'); });
beforeEach(() => { resetOrgWorld(); });
afterEach(async () => { cleanup(); await new Promise((r) => setTimeout(r, 0)); vi.restoreAllMocks(); });

describe('lire', () => {
  it('ouvre dans un nouvel onglet sans rien transmettre ; sans titre, le nom du site', async () => {
    show();
    const links = await within(await block()).findAllByRole('link');
    expect(links).toHaveLength(3);
    for (const a of links) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    }
    expect(links[1].textContent).toContain(`docs.google.com · ${t('you')}`);
    expect(links[2].textContent).toMatch(/^notion\.sonotion\.so · Jean Martin/);
  });

  it('une adresse dangereuse déjà enregistrée ne devient pas un lien', async () => {
    await new LocalStorageTeamLinksRepository().getLinks({ kind: 'project', id: P1 });
    localStorage.setItem(TEAM_LINKS_STORAGE_KEY, JSON.stringify(stored().map((l) => ({ ...l, url: 'javascript:alert(1)' }))));
    show();
    await block();
    expect(screen.queryAllByRole('link')).toEqual([]);
  });

  it('migration absente : aucun bloc ; panne : on le dit, sans « aucun lien »', async () => {
    const read = vi.spyOn(Repo, 'getLinks').mockResolvedValue(null as never);
    const { container } = show();
    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(container.querySelector('section')).toBeNull();
    cleanup();
    read.mockRejectedValue(makeApiError('not_allowed'));
    show();
    expect(await screen.findByText(t('loadFailed'))).toBeTruthy();
    expect(screen.queryByText(t('empty'))).toBeNull();
  });

  it('projet archivé : ni ajout ni retrait ; archivé et vide : rien', async () => {
    const work = new LocalStorageTeamProjectsRepository();
    await work.updateProject(P1, { archived: true });
    await work.updateProject('tproj-2', { archived: true });
    show();
    await within(await block()).findAllByRole('link');
    expect(within(await block()).queryAllByRole('button')).toEqual([]);
    cleanup();
    const read = vi.spyOn(Repo, 'getLinks');
    const { container } = show({ projectId: 'tproj-2' });
    await waitFor(() => expect(read).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(container.querySelector('section')).toBeNull();
  });

  it('un membre ajoute, mais ne retire que les siens', async () => {
    session.userId = MEMBER_ID;
    show();
    await addButton();
    expect(screen.queryAllByRole('button', { name: /^Retirer/ })).toEqual([]);
  });
});

describe('ajouter', () => {
  it('Entrée complète l’adresse et ajoute, sans atteindre la fiche', async () => {
    const outside = vi.fn();
    renderApp(<div onKeyDown={outside}><TeamLinks orgId={ORG_ID} projectId={P1} taskId="ttask-3" /></div>);
    const url = await openForm();
    expect(document.activeElement).toBe(url);
    type(url, 'figma.com/x');
    enter(url);
    enter(url);
    expect(await screen.findByRole('link', { name: /figma\.com/ })).toBeTruthy();
    expect(stored().filter((l) => l.url === 'https://figma.com/x')).toHaveLength(1);
    expect((url as HTMLInputElement).value).toBe('');
    expect(outside).not.toHaveBeenCalled();
  });

  it('refus sous le champ, saisie gardée', async () => {
    show();
    const url = await openForm();
    type(url, 'figma.com/fichier 12');
    enter(url);
    expect(screen.getByRole('alert').textContent).toBe(t('refusal.invalid'));
    expect(url.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
    vi.spyOn(Repo, 'addLink').mockRejectedValueOnce(new Error('panne')).mockRejectedValueOnce(makeApiError('attachment_limit'));
    type(url, 'https://figma.com');
    enter(url);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(t('refusal.failed')));
    enter(url);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(t('refusal.full', { max: 20 })));
    expect((url as HTMLInputElement).value).toBe('https://figma.com');
  });

  it('Échap referme le champ seul et rend le focus au bouton', async () => {
    show();
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    fireEvent(await openForm(), event);
    expect(event.defaultPrevented).toBe(true);
    await waitFor(async () => expect(document.activeElement).toBe(await addButton()));
  });

  it('au 20e, la phrase remplace le bouton ; un retrait en attente libère sa place', async () => {
    const repo = new LocalStorageTeamLinksRepository();
    const parent = { kind: 'project', id: P1 } as const;
    for (let i = 3; i < 20; i += 1) await repo.addLink({ orgId: ORG_ID, parent, url: `https://a.fr/${i}`, title: `Lien ${i}` });
    show();
    expect(await screen.findByText(t('full', { max: 20 }))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('add') })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: t('remove', { name: 'Lien 3' }) }));
    const url = await openForm();
    type(url, 'b.fr');
    enter(url);
    await waitFor(() => expect(stored().some((l) => l.url === 'https://b.fr/')).toBe(true));
    expect(stored().some((l) => l.title === 'Lien 3')).toBe(false);
    await screen.findByText(t('full', { max: 20 }));
    expect(document.activeElement?.tagName).toBe('H3');
  });
});

describe('retirer', () => {
  const removeFirst = async () => {
    fireEvent.click((await screen.findAllByRole('button', { name: /^Retirer/ }))[0]);
    return screen.getByRole('button', { name: /^Annuler le retrait/ });
  };

  it('« Annuler » prend le focus, rend la ligne et n’efface rien', async () => {
    const remove = vi.spyOn(Repo, 'removeLink');
    show();
    const undo = await removeFirst();
    expect(document.activeElement).toBe(undo);
    expect((await block()).querySelector('h3')?.textContent).toContain('(2)');
    expect(screen.getByRole('status').textContent).toBe(t('removedHint'));
    fireEvent.click(undo);
    expect(await screen.findAllByRole('link')).toHaveLength(3);
    expect(document.activeElement).toBe(screen.getAllByRole('button', { name: /^Retirer/ })[0]);
    expect(remove).not.toHaveBeenCalled();
  });

  it('quitter le bloc efface tout de suite, une fois', async () => {
    const remove = vi.spyOn(Repo, 'removeLink');
    const { unmount } = show();
    await removeFirst();
    unmount();
    await waitFor(() => expect(stored().some((l) => l.id === 'link-demo-1')).toBe(false));
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('un échec rend la ligne', async () => {
    vi.spyOn(Repo, 'removeLink').mockRejectedValue(makeApiError('not_allowed'));
    show();
    await removeFirst();
    window.dispatchEvent(new Event('pageshow'));
    const { flushRemovals } = await import('@/modules/team-attachments/removal-queue');
    await flushRemovals(['link-demo-1']);
    expect(await screen.findAllByRole('link')).toHaveLength(3);
  });
});
