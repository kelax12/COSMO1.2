// @vitest-environment jsdom
// Fiche d'objectif : ce qu'un enregistrement ne doit jamais perdre. Vrais dépôts de démo.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, lazyT, session, fakeAuth, ORG_ID } from '@/test/org-ui-harness';
import { LocalStorageTeamOKRsRepository } from '@/modules/team-okrs/local.repository';
import { LocalStorageOkrExecutionRepository } from '@/modules/team-okrs/execution.local.repository';
import type { TeamOKR } from '@/modules/team-okrs';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import TeamOKRModal from './TeamOKRModal';
import TeamOKRTab from './TeamOKRTab';

const t = lazyT('orgAdmin');
let okr: TeamOKR;

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(async () => {
  resetOrgWorld();
  setViewport('desktop');
  okr = (await new LocalStorageTeamOKRsRepository().getAll(ORG_ID)).find((o) => o.id === 'tokr-1')!;
});
afterEach(() => { vi.restoreAllMocks(); });

const openSheet = async () => {
  const onClose = vi.fn();
  renderApp(<TeamOKRModal orgId={ORG_ID} editingOKR={okr} onClose={onClose} />);
  const save = await screen.findByRole<HTMLButtonElement>('button', { name: t.t('okrModal.save') });
  return { onClose, save };
};
const titles = () => screen.getAllByRole('textbox', { name: t.t('okrModal.krPlaceholder') });

describe('TeamOKRModal, modification', () => {
  it('un résultat clé existant dont le nom est vidé n’est pas supprimé en silence', async () => {
    const { save } = await openSheet();
    expect(save.disabled).toBe(false);
    fireEvent.change(titles()[0], { target: { value: '' } });
    expect(save.disabled).toBe(true);
    expect(screen.getByText(t.t('okrModal.incompleteKr'))).toBeTruthy();
    fireEvent.change(titles()[0], { target: { value: 'Atteindre 2000 inscrits' } });
    expect(save.disabled).toBe(false);
  });

  it('une cible à zéro non plus, et une ligne neuve laissée vide ne bloque pas', async () => {
    const { save } = await openSheet();
    fireEvent.change(screen.getAllByRole('spinbutton', { name: t.t('okrModal.target') })[0], { target: { value: '0' } });
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getAllByRole('spinbutton', { name: t.t('okrModal.target') })[0], { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(lazyT('org').t('common.add')) }));
    expect(save.disabled).toBe(false);
  });

  it('l’avancement par les tâches survit quand les projets reliés n’ont pas pu être lus', async () => {
    okr = { ...okr, keyResults: okr.keyResults.map((k, i) => (i === 0 ? { ...k, progressMode: 'tasks' as const } : k)) };
    vi.spyOn(LocalStorageOkrExecutionRepository.prototype, 'getKRProjects').mockRejectedValue(new Error('réseau'));
    const sync = vi.spyOn(LocalStorageTeamOKRsRepository.prototype, 'update');
    const { save } = await openSheet();
    fireEvent.click(save);
    await waitFor(() => expect(sync).toHaveBeenCalled());
    const [, sent] = sync.mock.calls[0];
    expect(sent.keyResults?.[0]).toMatchObject({ id: 'tkr-1', progressMode: 'tasks' });
    expect(sent.openedKrValues).toEqual(Object.fromEntries(okr.keyResults.map((k) => [k.id, k.currentValue])));
  });

  it('ne se ferme pas pendant l’enregistrement : un refus garde la saisie', async () => {
    let refuse: (e: Error) => void = () => {};
    vi.spyOn(LocalStorageTeamOKRsRepository.prototype, 'update').mockReturnValue(new Promise((_, reject) => { refuse = reject; }));
    const { onClose, save } = await openSheet();
    fireEvent.change(titles()[0], { target: { value: 'Nouveau nom' } });
    fireEvent.click(save);
    await screen.findByRole('button', { name: t.t('okrModal.saving') });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(screen.getByRole<HTMLButtonElement>('button', { name: t.t('okrModal.cancel') }).disabled).toBe(true);
    refuse(new Error('refus'));
    await screen.findByRole('button', { name: t.t('okrModal.save') });
    expect((titles()[0] as HTMLInputElement).value).toBe('Nouveau nom');
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('TeamOKRTab', () => {
  it('une valeur vidée ou négative rend l’ancienne, jamais 0', async () => {
    const write = vi.spyOn(LocalStorageTeamOKRsRepository.prototype, 'updateKeyResult');
    renderApp(<TeamOKRTab orgId={ORG_ID} />, { route: '/entreprise/okr' });
    const kr = okr.keyResults.find((k) => k.progressMode !== 'tasks')!;
    const field = await screen.findByLabelText<HTMLInputElement>(t.t('okrTab.currentValueAria', { title: kr.title }), {}, { timeout: 5000 });
    for (const value of ['', '-3']) {
      fireEvent.change(field, { target: { value } });
      fireEvent.blur(field);
      expect(field.value).toBe(String(kr.currentValue));
    }
    expect(write).not.toHaveBeenCalled();
  });

  it('une lecture en échec ne dit pas « Aucun objectif », et se réessaie', async () => {
    const read = vi.spyOn(LocalStorageTeamOKRsRepository.prototype, 'getAll').mockRejectedValue(new Error('réseau'));
    renderApp(<TeamOKRTab orgId={ORG_ID} />, { route: '/entreprise/okr' });
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 });
    expect(screen.queryByText(t.t('okrTab.empty'))).toBeNull();
    read.mockRestore();
    fireEvent.click(alert.querySelector('button')!);
    expect((await screen.findAllByText(okr.title)).length).toBeGreaterThan(0);
  });
});
