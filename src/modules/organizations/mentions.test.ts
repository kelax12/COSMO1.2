// @vitest-environment jsdom
// Mentions d'entreprise remontees dans la boite de reception perso : seules
// les `mention` non lues, chacune avec son espace d'origine, dans les deux modes.
import { describe, it, expect, beforeEach } from 'vitest';
import { selectUnreadMentions } from './mentions';
import { mapOrgInbox } from './inbox.repository';
import { LocalStorageOrganizationsRepository } from './local.repository';
import type { OrgNotification, OrgNotificationKind } from './notifications';

const notif = (id: string, kind: OrgNotificationKind, over: Partial<OrgNotification> = {}): OrgNotification => ({
  id, orgId: 'o1', actorId: 'u2', kind, taskId: 't1', readAt: null, createdAt: '2026-11-01T10:00:00Z', ...over,
});

const ORGS = [{ id: 'o1', name: 'Acme' }, { id: 'o2', name: 'Globex' }];

describe('selectUnreadMentions', () => {
  it('ne garde que les mentions, jamais les autres types', () => {
    const kinds: OrgNotificationKind[] = ['task_assigned', 'comment', 'task_overdue', 'status_changed', 'automation'];
    const out = selectUnreadMentions([...kinds.map((k, i) => notif(`x${i}`, k)), notif('m1', 'mention')], ORGS);
    expect(out.map((m) => m.notification.id)).toEqual(['m1']);
  });

  it('écarte les mentions déjà lues', () => {
    const out = selectUnreadMentions([notif('m1', 'mention', { readAt: '2026-11-02T00:00:00Z' }), notif('m2', 'mention')], ORGS);
    expect(out.map((m) => m.notification.id)).toEqual(['m2']);
  });

  it('porte l espace d origine de chaque mention, la plus récente d abord', () => {
    const out = selectUnreadMentions([
      notif('m1', 'mention', { orgId: 'o1', createdAt: '2026-11-01T00:00:00Z' }),
      notif('m2', 'mention', { orgId: 'o2', createdAt: '2026-11-03T00:00:00Z' }),
    ], ORGS);
    expect(out.map((m) => [m.notification.id, m.spaceName])).toEqual([['m2', 'Globex'], ['m1', 'Acme']]);
  });

  it('organisation illisible (quittée) → espace null, jamais l identifiant', () => {
    const out = selectUnreadMentions([notif('m1', 'mention', { orgId: 'o-gone' })], ORGS);
    expect(out[0].spaceName).toBeNull();
  });
});

describe('double mode : la même source alimente le sélecteur', () => {
  beforeEach(() => localStorage.clear());

  it('Supabase : une mention de la RPC get_my_org_inbox ressort avec son espace', () => {
    const inbox = mapOrgInbox({
      notifications: [
        { id: 'a', org_id: 'o2', actor_id: 'u1', kind: 'mention', task_id: 't', read_at: null, created_at: 'c' },
        { id: 'b', org_id: 'o2', actor_id: 'u1', kind: 'task_assigned', task_id: 't', read_at: null, created_at: 'c' },
      ],
    });
    const out = selectUnreadMentions(inbox.notifications, ORGS);
    expect(out.map((m) => [m.notification.id, m.spaceName])).toEqual([['a', 'Globex']]);
  });

  it('démo : la mention seedée ressort avec le nom de l organisation démo', async () => {
    const repo = new LocalStorageOrganizationsRepository();
    const [inbox, orgs] = await Promise.all([repo.getMyOrgInbox(), repo.getMyOrganizations()]);
    const out = selectUnreadMentions(inbox.notifications, orgs);
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((m) => m.notification.kind === 'mention' && m.notification.readAt === null)).toBe(true);
    const demoOrg = orgs.find((o) => o.id === out[0].notification.orgId);
    expect(demoOrg).toBeDefined();
    expect(out[0].spaceName).toBe(demoOrg?.name);
  });
});
