// ═══════════════════════════════════════════════════════════════════
// ORGANIZATIONS MODULE - LocalStorage Repository (mode démo)
// ═══════════════════════════════════════════════════════════════════
//
// UNE entreprise fictive seedée au premier accès — « Nova Studio », où
// l'utilisateur démo est ADMIN (6 membres, 1 demande d'adhésion en attente
// pour tester l'inbox).
//
// ⚠️ Une SEULE, volontairement. Une seconde organisation
// (« Atelier Lune ») existait pour montrer la vue non-admin et le switcher.
// Elle coûtait plus qu'elle ne montrait : au-delà d'une organisation,
// `Layout` remplace le lien de navigation par un `<div role="button">` qui
// ouvre un menu, donc la démo perdait le clic milieu, l'ouverture en nouvel
// onglet, et demandait un clic de plus pour entrer dans l'espace entreprise.
// La couverture non-admin qu'elle portait n'est pas perdue : les tests la
// reconstituent eux-mêmes (`local.repository.test.ts`, `seedSecondOrg`).
//
// Seeds rechargées à chaque loginDemo() (sweep cosmo_* de clearDemoStorage).

import { IOrganizationsRepository } from './repository';
import { MyOrganization, Organization, OrgMember, OrgJoinRequest, OrgRole, UpdateOrganizationInput, OrgInviteLink, OrgInvitation, OrgRemovalNotice, OrgInbox } from './types';
import { readDemoNotifications } from './notifications';
import { ORGS_STORAGE_KEY, ORG_MEMBERS_STORAGE_KEY, ORG_JOIN_REQUESTS_STORAGE_KEY, ORG_INVITE_LINKS_STORAGE_KEY, ORG_MEMBER_PERMISSIONS_STORAGE_KEY } from './constants';
import type { OrgMemberPermissions, SetOrgPermissionsInput } from './permissions';
import { seedText } from '@/lib/seed-i18n';
import { readJsonArray, safeGetItem, safeSetItem, writeJsonOrThrow } from '@/lib/safe-json';
import { TEAM_PROJECTS_STORAGE_KEY, TEAM_TASKS_STORAGE_KEY } from '@/modules/team-projects/constants';
import type { TeamProject, TeamTask } from '@/modules/team-projects/types';
import { appendDemoAudit } from './local.audit';
import { makeApiError } from '@/lib/normalizeApiError';
import { DEMO_USER_ID, DEMO_MEMBERS, DEMO_JOIN_REQUESTS, localizedDemoOrgs } from './local.seed';
export { DEMO_ORG_ID } from './local.seed';

/**
 * Miroir de `release_member_work` (mig. 164) : quelqu'un qui n'a plus accès ne
 * reste assigné à aucune tâche OUVERTE, ni responsable d'aucun projet. Les
 * tâches terminées gardent leur assigné : c'est l'historique.
 */
function releaseMemberWork(orgId: string, userId: string): void {
  const tasks = readJsonArray<TeamTask>(TEAM_TASKS_STORAGE_KEY);
  if (tasks) {
    writeJsonOrThrow(TEAM_TASKS_STORAGE_KEY, tasks.map((t) =>
      t.orgId === orgId && !t.completed && t.assigneeIds?.includes(userId)
        ? { ...t, assigneeIds: t.assigneeIds.filter((id) => id !== userId) }
        : t,
    ));
  }
  const projects = readJsonArray<TeamProject>(TEAM_PROJECTS_STORAGE_KEY);
  if (projects) {
    writeJsonOrThrow(TEAM_PROJECTS_STORAGE_KEY, projects.map((p) =>
      p.orgId === orgId && p.ownerId === userId ? { ...p, ownerId: null } : p,
    ));
  }
}

// Miroir démo de `public.generate_join_code()` (mig. 083, faille M-7).
// 10 caractères (~49,5 bits) tirés par rejet des octets >= 248 : comme 256
// n'est pas multiple de 31, un simple `% 31` rendrait les lettres A..H
// ~12,5 % plus probables (biais modulo, CWE-331).
/** Nom affiché du compte démo dans l'organisation (« Vous » n'est pas un nom propre). */
const YOU_LABEL = { fr: 'Vous', en: 'You' } as const;

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 31 symboles

export const generateDemoJoinCode = (): string => {
  let code = 'COSMO-';
  const buf = new Uint8Array(1);
  while (code.length < 'COSMO-'.length + 10) {
    crypto.getRandomValues(buf);
    if (buf[0] >= 248) continue; // rejet → distribution uniforme
    code += JOIN_CODE_ALPHABET[buf[0] % 31];
  }
  return code;
};

// Lecture défensive : clone des seeds (faille B12), JSON.parse protégé (B14).
function readOrSeed<T>(key: string, seed: T): T {
  const data = safeGetItem(key);
  if (!data) {
    const clone = JSON.parse(JSON.stringify(seed)) as T;
    safeSetItem(key, JSON.stringify(clone));
    return clone;
  }
  try {
    return JSON.parse(data) as T;
  } catch {
    const clone = JSON.parse(JSON.stringify(seed)) as T;
    safeSetItem(key, JSON.stringify(clone));
    return clone;
  }
}

export class LocalStorageOrganizationsRepository implements IOrganizationsRepository {
  private getOrgsArray(): Organization[] {
    return readOrSeed<Organization[]>(ORGS_STORAGE_KEY, localizedDemoOrgs());
  }

  private saveOrgs(orgs: Organization[]): void {
    writeJsonOrThrow(ORGS_STORAGE_KEY, orgs);
  }

  private getMembersArray(): OrgMember[] {
    // `OrgMember` n'a pas de champ `id` (clé composite orgId+userId) :
    // localizeSeed ne s'applique pas telle quelle, d'où ce patch sur le seul
    // champ concerné, choisi par seedText.
    const you = seedText(YOU_LABEL);
    const seed = DEMO_MEMBERS.map((m) => (m.displayName === YOU_LABEL.fr ? { ...m, displayName: you } : m));
    return readOrSeed<OrgMember[]>(ORG_MEMBERS_STORAGE_KEY, seed);
  }

  private getRequestsArray(): OrgJoinRequest[] {
    return readOrSeed<OrgJoinRequest[]>(ORG_JOIN_REQUESTS_STORAGE_KEY, DEMO_JOIN_REQUESTS);
  }

  private saveRequests(requests: OrgJoinRequest[]): void {
    writeJsonOrThrow(ORG_JOIN_REQUESTS_STORAGE_KEY, requests);
  }

  // ─── Read ──────────────────────────────────────────────────────────

  async getMyOrganizations(): Promise<MyOrganization[]> {
    const orgs = this.getOrgsArray();
    const members = this.getMembersArray();
    return orgs
      .map((org) => {
        const me = members.find((m) => m.orgId === org.id && m.userId === DEMO_USER_ID);
        return me ? { ...org, myRole: me.role } : null;
      })
      .filter((o): o is MyOrganization => o !== null);
  }

  async getMembers(orgId: string): Promise<OrgMember[]> {
    return this.getMembersArray().filter((m) => m.orgId === orgId);
  }

  async getPendingJoinRequests(orgId: string): Promise<OrgJoinRequest[]> {
    return this.getRequestsArray().filter((r) => r.orgId === orgId && r.status === 'pending');
  }

  async getMySentJoinRequest(): Promise<OrgJoinRequest | null> {
    return this.getRequestsArray().find((r) => r.userId === DEMO_USER_ID && r.status === 'pending') ?? null;
  }

  /**
   * En demo il n'y a aucune requete a economiser : on rappelle les methodes
   * unitaires. Ce qui compte est que la FORME rendue soit la meme qu'en prod,
   * sans quoi les selecteurs qui la decoupent divergeraient entre les deux
   * modes. Les notifications ne passent pas par ici : elles ont leur propre
   * source localStorage (`notifications.ts`), relue ici telle quelle.
   */
  async getMyOrgInbox(): Promise<OrgInbox> {
    const [invitations, removalNotices, myJoinRequest] = await Promise.all([
      this.getMyOrgInvitations(),
      this.getMyOrgRemovalNotices(),
      this.getMySentJoinRequest(),
    ]);
    const joinRequests = this.getRequestsArray().filter((r) => r.status === 'pending');
    // `badgeTasks` reste vide en demo, volontairement : il n'y a aucune requete
    // a economiser, et les taches d'equipe locales sont deja lues gratuitement
    // par `useOrgBadges` (cf. le commentaire de ce hook). Fabriquer ici une
    // seconde derivation des memes seeds ferait DEUX definitions de « nouvelle
    // assignation », donc deux chiffres qui finiraient par diverger.
    return {
      invitations, removalNotices, myJoinRequest, joinRequests,
      notifications: readDemoNotifications(), badgeTasks: [],
    };
  }

  // ─── Write ─────────────────────────────────────────────────────────

  async createOrganization(name: string): Promise<Organization> {
    // Multi-org : créer une nouvelle org est désormais possible en démo.
    const orgs = this.getOrgsArray();
    const org: Organization = {
      id: crypto.randomUUID(),
      name,
      joinCode: generateDemoJoinCode(),
      ownerId: DEMO_USER_ID,
      createdAt: new Date().toISOString(),
    };
    this.saveOrgs([...orgs, org]);
    const members = this.getMembersArray();
    members.push({
      orgId: org.id,
      userId: DEMO_USER_ID,
      role: 'admin',
      joinedAt: new Date().toISOString(),
      displayName: seedText(YOU_LABEL),
      email: 'demo@cosmo.app',
    });
    writeJsonOrThrow(ORG_MEMBERS_STORAGE_KEY, members);
    return org;
  }

  async requestJoin(code: string): Promise<{ orgName: string }> {
    const org = this.getOrgsArray().find((o) => o.joinCode === code.toUpperCase().trim());
    // Erreur générique (même comportement que la prod : pas de leak).
    if (!org) throw makeApiError('invalid_link');
    const isMember = this.getMembersArray().some(
      (m) => m.orgId === org.id && m.userId === DEMO_USER_ID,
    );
    if (isMember) throw makeApiError('already_a_member');
    throw makeApiError('demo_unavailable');
  }

  // --- Invitations nominatives (mig. 105) ---------------------------
  // Le mode demo est mono-utilisateur : il n existe personne pour emettre
  // une invitation vers le compte demo, ni personne a inviter reellement.
  // On garde les trois methodes pour respecter le contrat de l interface,
  // avec le meme parti pris que requestJoin ci-dessus : un message honnete
  // plutot qu une fausse reussite.

  async inviteFriendToOrg(_orgId: string, _friendUserId: string): Promise<void> {
    throw makeApiError('demo_unavailable');
  }

  async getMyOrgInvitations(): Promise<OrgInvitation[]> {
    return [];
  }

  // Aucune invitation n'est jamais réellement envoyée en démo
  // (`inviteFriendToOrg` lève systématiquement) : il n'y a donc jamais rien
  // « en attente » à distinguer.
  async getPendingSentInvitationIds(_orgId: string): Promise<string[]> {
    return [];
  }

  async respondOrgInvitation(_invitationId: string, _accept: boolean): Promise<void> {
    throw makeApiError('demo_unavailable');
  }

  async getMyOrgRemovalNotices(): Promise<OrgRemovalNotice[]> {
    return [];
  }

  async dismissOrgRemovalNotice(_noticeId: string): Promise<void> {
    // Rien a acquitter en demo : personne ne peut y retirer le compte demo.
  }

  async respondJoinRequest(requestId: string, accept: boolean): Promise<void> {
    const requests = this.getRequestsArray();
    const req = requests.find((r) => r.id === requestId);
    if (!req || req.status !== 'pending') {
      throw makeApiError('not_found');
    }
    req.status = accept ? 'accepted' : 'rejected';
    this.saveRequests(requests);

    if (accept) {
      const members = this.getMembersArray();
      if (!members.some((m) => m.orgId === req.orgId && m.userId === req.userId)) {
        members.push({
          orgId: req.orgId,
          userId: req.userId,
          role: 'member',
          joinedAt: new Date().toISOString(),
          displayName: req.requesterName ?? 'Membre',
          email: req.requesterEmail,
          avatar: req.requesterAvatar,
        });
        writeJsonOrThrow(ORG_MEMBERS_STORAGE_KEY, members);
        appendDemoAudit({ orgId: req.orgId, action: 'member.joined', targetType: 'member', targetUserId: req.userId });
        // Rôle par défaut (mig. 230). Import différé : roles.local importe ce fichier.
        const { assignDefaultRoleOnJoin } = await import('./roles.local.repository');
        assignDefaultRoleOnJoin(req.orgId, req.userId);
      }
    }
  }

  async cancelJoinRequest(requestId: string): Promise<void> {
    this.saveRequests(this.getRequestsArray().filter((r) => r.id !== requestId));
  }

  async updateOrganization(orgId: string, input: UpdateOrganizationInput): Promise<Organization> {
    const orgs = this.getOrgsArray();
    const org = orgs.find((o) => o.id === orgId);
    if (!org) throw makeApiError('not_found');
    const me = this.getMembersArray().find((m) => m.orgId === orgId && m.userId === DEMO_USER_ID);
    if (me?.role !== 'admin') throw makeApiError('not_org_admin');
    if (input.name !== undefined && input.name !== org.name) {
      appendDemoAudit({ orgId, action: 'org.renamed', targetType: 'org', targetId: orgId, meta: { from: org.name, to: input.name } });
    }
    if (input.name !== undefined) org.name = input.name;
    if (input.description !== undefined) org.description = input.description;
    if (input.industry !== undefined) org.industry = input.industry;
    if (input.avatarUrl !== undefined) org.avatarUrl = input.avatarUrl ?? undefined;
    this.saveOrgs(orgs);
    return org;
  }

  async deleteOrganization(orgId: string): Promise<void> {
    const me = this.getMembersArray().find((m) => m.orgId === orgId && m.userId === DEMO_USER_ID);
    if (me?.role !== 'admin') throw makeApiError('not_org_admin');
    this.saveOrgs(this.getOrgsArray().filter((o) => o.id !== orgId));
    this.saveMembers(this.getMembersArray().filter((m) => m.orgId !== orgId));
    this.saveRequests(this.getRequestsArray().filter((r) => r.orgId !== orgId));
  }

  async transferOwnership(orgId: string, newOwnerId: string): Promise<void> {
    const orgs = this.getOrgsArray();
    const org = orgs.find((o) => o.id === orgId);
    if (!org) throw makeApiError('not_found');
    if (org.ownerId !== DEMO_USER_ID) throw makeApiError('not_org_owner');
    const members = this.getMembersArray();
    if (!members.some((m) => m.orgId === orgId && m.userId === newOwnerId)) {
      throw makeApiError('not_org_member');
    }
    org.ownerId = newOwnerId;
    this.saveOrgs(orgs);
    appendDemoAudit({ orgId, action: 'org.owner_transferred', targetType: 'org', targetId: orgId, targetUserId: newOwnerId });
    // Le nouveau propriétaire devient admin (miroir de la RPC 081).
    this.saveMembers(members.map((m) =>
      m.orgId === orgId && m.userId === newOwnerId ? { ...m, role: 'admin' as const } : m,
    ));
  }

  // ─── Administration ────────────────────────────────────────────────

  private saveMembers(members: OrgMember[]): void {
    writeJsonOrThrow(ORG_MEMBERS_STORAGE_KEY, members);
  }

  private adminCount(members: OrgMember[], orgId: string): number {
    return members.filter((m) => m.orgId === orgId && m.role === 'admin').length;
  }

  /** Mig. 290 : le propriétaire transmet la propriété avant de partir ou de perdre son rôle. */
  private assertNotOwner(orgId: string, userId: string): void {
    if (this.getOrgsArray().find((o) => o.id === orgId)?.ownerId === userId) throw makeApiError('owner_must_transfer');
  }

  async setMemberRole(orgId: string, userId: string, role: OrgRole): Promise<void> {
    const members = this.getMembersArray();
    const member = members.find((m) => m.orgId === orgId && m.userId === userId);
    if (!member) throw makeApiError('not_found');
    if (role !== 'admin') this.assertNotOwner(orgId, userId);
    if (member.role === 'admin' && role !== 'admin' && this.adminCount(members, orgId) <= 1) {
      throw makeApiError('last_admin');
    }
    if (member.role !== role) {
      appendDemoAudit({ orgId, action: 'member.role_changed', targetType: 'member', targetUserId: userId, meta: { from: member.role, to: role } });
    }
    member.role = role;
    this.saveMembers(members);
  }

  async removeMember(orgId: string, userId: string): Promise<void> {
    const members = this.getMembersArray();
    const member = members.find((m) => m.orgId === orgId && m.userId === userId);
    if (!member) throw makeApiError('not_found');
    this.assertNotOwner(orgId, userId);
    if (member.role === 'admin' && this.adminCount(members, orgId) <= 1) {
      throw makeApiError('last_admin');
    }
    // Re-parentage des subordonnés vers le grand-parent (miroir de la RPC).
    const next = members
      .map((m) =>
        m.orgId === orgId && m.managerId === userId ? { ...m, managerId: member.managerId ?? null } : m,
      )
      .filter((m) => !(m.orgId === orgId && m.userId === userId));
    this.saveMembers(next);
    releaseMemberWork(orgId, userId);
    appendDemoAudit({ orgId, action: 'member.removed', targetType: 'member', targetUserId: userId });
  }

  async leaveOrganization(orgId: string): Promise<void> {
    const members = this.getMembersArray();
    const me = members.find((m) => m.orgId === orgId && m.userId === DEMO_USER_ID);
    if (!me) throw makeApiError('not_org_member');
    this.assertNotOwner(orgId, DEMO_USER_ID);
    if (me.role === 'admin' && this.adminCount(members, orgId) <= 1) {
      throw makeApiError('last_admin');
    }
    // Re-parentage des subordonnés vers le grand-parent (miroir de la RPC).
    const next = members
      .map((m) =>
        m.orgId === orgId && m.managerId === DEMO_USER_ID ? { ...m, managerId: me.managerId ?? null } : m,
      )
      .filter((m) => !(m.orgId === orgId && m.userId === DEMO_USER_ID));
    this.saveMembers(next);
    releaseMemberWork(orgId, DEMO_USER_ID);
    appendDemoAudit({ orgId, action: 'member.left', targetType: 'member', targetUserId: DEMO_USER_ID });
  }

  // ─── Pyramide (v2) ────────────────────────────────────────────────

  /** Sous-arbre strict de `root` (ids), cap 50 niveaux (miroir SQL). */
  private subtreeOf(members: OrgMember[], orgId: string, root: string): Set<string> {
    const out = new Set<string>();
    let frontier = [root];
    for (let depth = 0; depth < 50 && frontier.length > 0; depth++) {
      const next: string[] = [];
      for (const m of members) {
        if (m.orgId === orgId && m.managerId && frontier.includes(m.managerId) && !out.has(m.userId)) {
          out.add(m.userId);
          next.push(m.userId);
        }
      }
      frontier = next;
    }
    return out;
  }

  async setMemberManager(orgId: string, userId: string, managerId: string | null): Promise<void> {
    const members = this.getMembersArray();
    const target = members.find((m) => m.orgId === orgId && m.userId === userId);
    if (!target) throw makeApiError('not_found');

    const me = members.find((m) => m.orgId === orgId && m.userId === DEMO_USER_ID);
    const isAdmin = me?.role === 'admin';
    if (!isAdmin) {
      const mySubtree = this.subtreeOf(members, orgId, DEMO_USER_ID);
      if (!mySubtree.has(userId)) {
        throw makeApiError('out_of_scope');
      }
      if (managerId === null) {
        throw makeApiError('not_org_admin');
      }
      if (managerId !== DEMO_USER_ID && !mySubtree.has(managerId)) {
        throw makeApiError('out_of_scope');
      }
    }

    if (managerId !== null) {
      if (managerId === userId) throw makeApiError('hierarchy_cycle');
      if (!members.some((m) => m.orgId === orgId && m.userId === managerId)) {
        throw makeApiError('not_org_member');
      }
      // Anti-cycle : la destination ne peut pas être un descendant de la cible.
      if (this.subtreeOf(members, orgId, userId).has(managerId)) {
        throw makeApiError('hierarchy_cycle');
      }
    }

    target.managerId = managerId;
    this.saveMembers(members);
  }

  // ─── Invitations placées (v2, lot 1c) ──────────────────────────────

  private getInviteLinksArray(): OrgInviteLink[] {
    return readOrSeed<OrgInviteLink[]>(ORG_INVITE_LINKS_STORAGE_KEY, []);
  }

  private saveInviteLinks(links: OrgInviteLink[]): void {
    writeJsonOrThrow(ORG_INVITE_LINKS_STORAGE_KEY, links);
  }

  async createInviteLink(orgId: string, managerId: string | null): Promise<OrgInviteLink> {
    const members = this.getMembersArray();
    const me = members.find((m) => m.orgId === orgId && m.userId === DEMO_USER_ID);
    if (!me) throw makeApiError('not_org_member');
    const isAdmin = me.role === 'admin';
    if (!isAdmin) {
      // Manager : lien uniquement sous soi ou son sous-arbre.
      const mySubtree = this.subtreeOf(members, orgId, DEMO_USER_ID);
      if (managerId === null || (managerId !== DEMO_USER_ID && !mySubtree.has(managerId))) {
        throw makeApiError('out_of_scope');
      }
    }
    const link: OrgInviteLink = {
      id: crypto.randomUUID(),
      orgId,
      managerId,
      createdBy: DEMO_USER_ID,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      claimedAt: null,
    };
    this.saveInviteLinks([link, ...this.getInviteLinksArray()]);
    return link;
  }

  async getInviteLinks(orgId: string): Promise<OrgInviteLink[]> {
    const now = Date.now();
    return this.getInviteLinksArray().filter(
      (l) => l.orgId === orgId && !l.claimedAt && new Date(l.expiresAt).getTime() > now,
    );
  }

  async revokeInviteLink(linkId: string): Promise<void> {
    this.saveInviteLinks(this.getInviteLinksArray().filter((l) => l.id !== linkId));
  }

  async claimInviteLink(_token: string): Promise<{ orgId: string; orgName: string }> {
    // Démo mono-utilisateur : un lien s'adresse à quelqu'un d'autre.
    throw makeApiError('demo_unavailable');
  }

  async regenerateJoinCode(orgId: string): Promise<string> {
    const orgs = this.getOrgsArray();
    const org = orgs.find((o) => o.id === orgId);
    if (!org) throw makeApiError('not_found');
    const me = this.getMembersArray().find((m) => m.orgId === orgId && m.userId === DEMO_USER_ID);
    if (me?.role !== 'admin') throw makeApiError('not_org_admin');
    const code = generateDemoJoinCode();
    org.joinCode = code;
    this.saveOrgs(orgs);
    return code;
  }

  // ─── Permissions par membre (mig. 115) ─────────────────────────────
  //
  // Aucune seed : la démo part sans surcharge, exactement comme une vraie
  // organisation qui n'a jamais ouvert la fiche. L'utilisateur démo est admin
  // de « Nova Studio », donc tout lui reste ouvert quoi qu'il règle.

  private getPermissionsArray(): OrgMemberPermissions[] {
    return readOrSeed<OrgMemberPermissions[]>(ORG_MEMBER_PERMISSIONS_STORAGE_KEY, []);
  }

  async getMemberPermissions(orgId: string): Promise<OrgMemberPermissions[]> {
    return this.getPermissionsArray().filter((p) => p.orgId === orgId);
  }

  async setMemberPermissions(
    orgId: string,
    userId: string,
    input: SetOrgPermissionsInput,
  ): Promise<void> {
    const target = this.getMembersArray().find((m) => m.orgId === orgId && m.userId === userId);
    if (!target) throw makeApiError('not_found');
    // Miroir de la garde serveur : un admin détient tout par construction.
    if (target.role === 'admin') {
      throw makeApiError('forbidden');
    }
    const all = this.getPermissionsArray();
    const stored = all.find((p) => p.orgId === orgId && p.userId === userId);
    const rows = all.filter((p) => p !== stored);
    rows.push({
      orgId,
      userId,
      overrides: { ...stored?.overrides, ...input.overrides },
      assignTargets: input.assignTargets === undefined ? stored?.assignTargets ?? null : input.assignTargets,
    });
    writeJsonOrThrow(ORG_MEMBER_PERMISSIONS_STORAGE_KEY, rows);
    appendDemoAudit({ orgId, action: 'member.permissions_changed', targetType: 'member', targetUserId: userId });
  }
}
