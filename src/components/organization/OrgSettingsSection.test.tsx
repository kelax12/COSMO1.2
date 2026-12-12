// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { MyOrganization, OrgMember } from '@/modules/organizations';
import OrgSettingsSection from './OrgSettingsSection';

const setActiveOrgId = vi.fn();
const navigate = vi.fn();
const leaveMutate = vi.fn();
const transferMutate = vi.fn();
const deleteRun = vi.fn();
const perms = vi.hoisted(() => ({ can: {} as Record<string, boolean> }));

vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigate,
}));
vi.mock('@/modules/organizations', () => ({
  useActiveOrganization: () => ({
    organizations: [
      { id: 'o1', name: 'Nova', myRole: 'admin' },
      { id: 'o2', name: 'Autre', myRole: 'member' },
    ],
    setActiveOrgId,
  }),
  useMyOrgPermissions: () => ({ can: perms.can }),
  useLeaveOrganization: () => ({ mutate: leaveMutate, isPending: false }),
  useTransferOwnership: () => ({ mutate: transferMutate, isPending: false }),
}));
vi.mock('@/pages/organization/useDeleteOrgFlow', () => ({
  useDeleteOrgFlow: () => ({ run: deleteRun, isPending: false }),
}));
vi.mock('@/components/organization/org-config.lazy', () => ({
  OrgConfigSettings: ({ part }: { part: string }) => <div data-testid="config">{part}</div>,
}));
vi.mock('./OrgPlanChip', () => ({
  default: ({ onOpen }: { onOpen: () => void }) => (
    <button type="button" onClick={onOpen}>
      plan-chip
    </button>
  ),
}));
vi.mock('./OrgProfileForm', () => ({ default: () => <div data-testid="profile-form" /> }));
vi.mock('./MobileOrgSettingsHome', () => ({
  default: () => null,
  MobileOrgSettingsBack: () => null,
}));
vi.mock('./MyPermissionsCard', () => ({ default: () => <div data-testid="my-rights" /> }));

const stub = (id: string) => ({ default: () => <div data-testid={id} /> });
vi.mock('@/components/organization/OrgInviteSection', () => stub('invite'));
vi.mock('@/components/organization/OrgTasksExportSection', () => stub('export'));
vi.mock('@/components/organization/OrgReportsSection', () => stub('reports'));
vi.mock('@/components/organization/OrgAuditLogSection', () => stub('audit'));
vi.mock('@/components/organization/TeamCategoryTreeManager', () => stub('categories'));
vi.mock('@/components/organization/OrgSettingsPermissions', () => stub('permissions'));
vi.mock('@/components/organization/OrgRolesSettings', () => stub('roles'));
vi.mock('@/components/organization/InviteByEmailDialog', () => stub('invite-dialog'));
vi.mock('@/components/organization/OffboardMemberDialog', () => stub('offboard'));
vi.mock('@/components/organization/OrgNotificationSettingsDialog', () => ({
  default: () => <div role="dialog" aria-label="notif-dialog" />,
}));
vi.mock('@/components/organization/TransferOwnershipDialog', () => ({
  default: ({ onConfirm, onCancel }: { onConfirm: (id: string) => void; onCancel: () => void }) => (
    <div role="dialog" aria-label="transfer-dialog">
      <button type="button" onClick={() => onConfirm('u2')}>
        transfer-ok
      </button>
      <button type="button" onClick={onCancel}>
        transfer-cancel
      </button>
    </div>
  ),
}));
vi.mock('@/components/organization/ConfirmLeaveOrgDialog', () => ({
  default: ({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) => (
    <div role="dialog" aria-label="leave-dialog">
      <button type="button" onClick={onConfirm}>
        leave-ok
      </button>
      <button type="button" onClick={onCancel}>
        leave-cancel
      </button>
    </div>
  ),
}));
vi.mock('@/components/organization/DeleteOrganizationDialog', () => ({
  default: ({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) => (
    <div role="dialog" aria-label="delete-dialog">
      <button type="button" onClick={onConfirm}>
        delete-ok
      </button>
      <button type="button" onClick={onCancel}>
        delete-cancel
      </button>
    </div>
  ),
}));

const org = { id: 'o1', name: 'Nova', ownerId: 'u1', industry: 'Design', description: '', avatarUrl: null } as unknown as MyOrganization;
const members = [{ userId: 'u1' }, { userId: 'u2' }] as unknown as OrgMember[];

const base = {
  org,
  members,
  currentUserId: 'u2',
  isOwner: false,
  isAdmin: false,
  canInvite: false,
  seatsFull: false,
  seatsQuota: 10,
};

const renderSection = (over: Partial<React.ComponentProps<typeof OrgSettingsSection>> = {}) =>
  render(
    <MemoryRouter>
      <OrgSettingsSection {...base} {...over} />
    </MemoryRouter>
  );

const panel = (id: string) => document.querySelector(`[data-guide-id="settings-panel-${id}"]`) as HTMLButtonElement | null;
const go = (id: string) => fireEvent.click(panel(id)!);

beforeEach(() => {
  [setActiveOrgId, navigate, leaveMutate, transferMutate, deleteRun].forEach((m) => m.mockReset());
  perms.can = {};
});

describe('OrgSettingsSection : membre simple', () => {
  it('ne voit que ses rubriques : pas de securite, audit, forfait, categories, permissions', () => {
    renderSection();
    expect(panel('profile')).toBeTruthy();
    expect(panel('invite')).toBeTruthy();
    expect(panel('notifications')).toBeTruthy();
    ['security', 'audit', 'plan', 'categories', 'permissions', 'reports'].forEach((id) => expect(panel(id)).toBeNull());
    expect(screen.queryByTestId('profile-form')).toBeNull();
    expect(screen.getByText(/Nova/)).toBeTruthy();
    expect(panel('profile')!.getAttribute('aria-current')).toBe('page');
  });

  it('un droit delegue ouvre la rubrique : categories, puis roles et permissions', async () => {
    perms.can = { 'category.manage': true, 'role.manage': true };
    renderSection();
    go('categories');
    expect(await screen.findByTestId('categories')).toBeTruthy();
    go('permissions');
    expect(await screen.findByTestId('roles')).toBeTruthy();
    expect(screen.queryByTestId('permissions')).toBeNull();
  });

  it('quitter l\'organisation : confirmation, puis mutation', async () => {
    renderSection();
    go('danger');
    expect(screen.queryByRole('button', { name: /Supprimer/ })).toBeNull();
    const leave = screen.getAllByRole('button').find((b) => /quitter/i.test(b.textContent ?? '') && !b.hasAttribute('data-guide-id'))!;
    fireEvent.click(leave);
    fireEvent.click(await screen.findByRole('button', { name: 'leave-ok' }));
    expect(leaveMutate.mock.calls[0][0]).toBe('o1');
  });

  it('changer d\'organisation active : l\'organisation courante est inerte, une autre navigue', () => {
    renderSection();
    go('orgs');
    const buttons = screen.getAllByRole('button').filter((b) => /Nova|Autre/.test(b.textContent ?? ''));
    const current = buttons.find((b) => /Nova/.test(b.textContent ?? '')) as HTMLButtonElement;
    const other = buttons.find((b) => /Autre/.test(b.textContent ?? '')) as HTMLButtonElement;
    expect(current.disabled).toBe(true);
    fireEvent.click(other);
    expect(setActiveOrgId).toHaveBeenCalledWith('o2');
    expect(navigate).toHaveBeenCalledWith('/entreprise');
  });

  it('notifications : ouvre le dialogue de preferences', async () => {
    renderSection();
    go('notifications');
    fireEvent.click(screen.getByRole('button', { name: /notif/i }));
    expect(await screen.findByRole('dialog', { name: 'notif-dialog' })).toBeTruthy();
  });
});

describe('OrgSettingsSection : administrateur', () => {
  it('profil editable, securite = partie de configuration, audit et rapports si droit', async () => {
    renderSection({ isAdmin: true, canReports: true });
    expect(screen.getByTestId('profile-form')).toBeTruthy();
    go('security');
    expect(screen.getByTestId('config').textContent).toBe('security');
    go('audit');
    expect(await screen.findByTestId('audit')).toBeTruthy();
    go('reports');
    expect(await screen.findByTestId('reports')).toBeTruthy();
    go('export');
    expect(await screen.findByTestId('export')).toBeTruthy();
    go('myRights');
    expect(screen.getByTestId('my-rights')).toBeTruthy();
    go('permissions');
    expect(await screen.findByTestId('permissions')).toBeTruthy();
    expect(panel('plan')).toBeNull();
  });

  it('une rubrique ouverte a l\'arrivee, et repli sur le profil si elle n\'est plus visible', async () => {
    renderSection({ isAdmin: true, canReports: true, initialPanel: 'reports' });
    expect(await screen.findByTestId('reports')).toBeTruthy();
    expect(panel('reports')!.getAttribute('aria-current')).toBe('page');
    cleanup();
    renderSection({ initialPanel: 'reports' });
    expect(panel('profile')!.getAttribute('aria-current')).toBe('page');
    expect(panel('reports')).toBeNull();
  });

  it('inviter : l\'ouverture de la rubrique charge la section', async () => {
    renderSection({ isAdmin: true });
    go('invite');
    expect(await screen.findByTestId('invite')).toBeTruthy();
  });
});

describe('OrgSettingsSection : proprietaire', () => {
  it('forfait : la pastille ouvre la facturation', () => {
    renderSection({ isOwner: true, isAdmin: true });
    go('plan');
    fireEvent.click(screen.getByRole('button', { name: 'plan-chip' }));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(String(navigate.mock.calls[0][0])).toContain('billing');
  });

  it('transfert de propriete : confirmation lancee avec le nouveau proprietaire', async () => {
    renderSection({ isOwner: true, isAdmin: true });
    go('danger');
    const transfer = document.querySelector('[data-guide-id="settings-transfer-ownership"]') as HTMLButtonElement;
    fireEvent.click(transfer);
    fireEvent.click(await screen.findByRole('button', { name: 'transfer-ok' }));
    expect(transferMutate.mock.calls[0][0]).toEqual({ orgId: 'o1', newOwnerId: 'u2' });
  });

  it('suppression : jamais sans confirmation, annulable, puis flux de suppression', async () => {
    renderSection({ isOwner: true, isAdmin: true });
    go('danger');
    const del = screen.getAllByRole('button').find((b) => b.className.includes('bg-red-600'))!;
    fireEvent.click(del);
    fireEvent.click(await screen.findByRole('button', { name: 'delete-cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'delete-dialog' })).toBeNull());
    expect(deleteRun).not.toHaveBeenCalled();
    fireEvent.click(del);
    fireEvent.click(await screen.findByRole('button', { name: 'delete-ok' }));
    expect(deleteRun).toHaveBeenCalledWith('o1');
  });

  it('seul au monde : pas de transfert possible', () => {
    renderSection({ isOwner: true, isAdmin: true, members: [{ userId: 'u1' }] as unknown as OrgMember[] });
    go('danger');
    expect(document.querySelector('[data-guide-id="settings-transfer-ownership"]')).toBeNull();
  });
});
