// @vitest-environment jsdom
// Un écran de droits qui n’a rien pu lire ne propose pas de les réécrire.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID, ADMIN_ID } from '@/test/org-ui-harness';
import type { OrgMember } from '@/modules/organizations';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import OrgSettingsPermissions from './OrgSettingsPermissions';
import MemberDirectory from './MemberDirectory';
import OrgRolesSettings from './OrgRolesSettings';
import { LocalStorageOrganizationsRepository } from '@/modules/organizations/local.repository';
import { LocalStorageOrgConfigRepository } from '@/modules/org-config/local.repository';

// Les dépôts de la fabrique sont des mandataires paresseux : on espionne les classes.
const orgs = LocalStorageOrganizationsRepository.prototype;
const config = LocalStorageOrgConfigRepository.prototype;
const org = lazyT('org');
const ta = lazyT('orgAdmin');
let members: OrgMember[] = [];
const common = () => ({ orgId: ORG_ID, members, currentUserId: ADMIN_ID, isAdmin: true });

/** Fait échouer la première lecture ; la suivante rend la vraie réponse. */
const failOnce = <T extends object>(repo: T, method: keyof T & string) =>
  vi.spyOn(repo as unknown as Record<string, () => Promise<unknown>>, method).mockRejectedValueOnce(new Error('réseau'));

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(async () => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
  resetOrgWorld();
  setViewport('desktop');
  members = await demoMembers();
});
afterEach(() => vi.restoreAllMocks());

describe('droits illisibles : rien à réécrire', () => {
  it('Paramètres : pas de fiche ouvrable tant que les réglages ne sont pas lus', async () => {
    failOnce(orgs, 'getMemberPermissions');
    renderApp(<OrgSettingsPermissions {...common()} />, { route: '/entreprise/settings' });
    expect(await screen.findByText(new RegExp(ta.t('loadErrors.permissions')))).toBeTruthy();
    expect(screen.queryByText(members[1]!.displayName)).toBeNull();
  });

  it('Annuaire : « Permissions » n’ouvre pas une fiche vierge', async () => {
    vi.spyOn(orgs, 'getMemberPermissions').mockRejectedValue(new Error('réseau'));
    const target = members.find((m) => m.role !== 'admin')!;
    renderApp(<MemberDirectory {...common()} ownerId={ADMIN_ID} />, { route: '/entreprise/members' });
    const row = (await screen.findByText(target.displayName)).closest('li') as HTMLElement;
    const trigger = Array.from(row.querySelectorAll('[aria-haspopup="menu"]')).pop() as HTMLElement;
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`${org.t('permissions.menuItem')}|${ta.t('directory.customizeRole')}`) }));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Rôle « Membre » : non modifiable, avec un moyen de réessayer', async () => {
    failOnce(config, 'getSettings');
    renderApp(<OrgRolesSettings orgId={ORG_ID} members={members} isAdmin />, { route: '/entreprise/settings' });
    expect(await screen.findByText(new RegExp(ta.t('loadErrors.permissions')))).toBeTruthy();
    expect((screen.getByRole('button', { name: new RegExp(org.t('roles.member')) }) as HTMLButtonElement).disabled).toBe(true);
  });
});
