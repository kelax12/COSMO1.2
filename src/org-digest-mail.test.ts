// ═══════════════════════════════════════════════════════════════════
// `org-digest` : composition du courriel et droits de lecture au moment de
// l'envoi (`_shared/org-digest-*`, `org-mail-*`, modules purs exécutés ici).
// ═══════════════════════════════════════════════════════════════════
import { describe, it, expect } from 'vitest';
import { buildOrgLink } from './components/organization/deep-link.helpers';
import {
  composeDigest, digestSubject, digestTime, projectUrl, taskUrl, toDigestLocale,
  MAX_INFO_LINES, type DigestInput, type DigestItem,
} from '../supabase/functions/_shared/org-digest-text';
import { readableProjectIds, type AccessSnapshot } from '../supabase/functions/_shared/org-mail-access';
import { buildItems, type DigestContext, type DigestSourceRow } from '../supabase/functions/_shared/org-digest-build';
import { loadAccess, selectIn, type MailDb } from '../supabase/functions/_shared/org-mail-data';
import { sendDigest } from '../supabase/functions/_shared/org-mail-send';

const APP = 'https://thecosmo.app';
const NOW = Date.parse('2026-12-28T06:30:00Z');

const item = (over: Partial<DigestItem> = {}): DigestItem => ({
  kind: 'task_assigned', actorName: 'Marie', createdAt: '2026-09-26T12:30:00Z',
  task: { id: 't1', name: 'Devis' }, project: { id: 'p1', name: 'Site' },
  statusTo: null, health: null, needsValidation: false, ...over,
});
const input = (items: DigestItem[], over: Partial<DigestInput> = {}): DigestInput => ({
  mode: 'hourly', orgName: 'Acme', items, locale: 'fr', timeZone: 'Europe/Paris', appUrl: APP, ...over,
});

describe('K3 : la tâche et le projet sont nommés', () => {
  it('sujet horaire d une assignation, fr, en, hr', () => {
    expect(digestSubject(input([item()]))).toBe('Acme : Marie vous a confié « Devis » (Site)');
    expect(digestSubject(input([item()], { locale: 'en' }))).toBe('Acme: Marie assigned you “Devis” (Site)');
    expect(digestSubject(input([item()], { locale: 'hr' }))).toBe('Acme: Marie vam dodjeljuje zadatak „Devis“ (Site)');
  });

  it('le corps nomme la tâche, le projet, ce qui s est passé et par qui', () => {
    const mail = composeDigest(input([item(), item({ kind: 'comment', actorName: 'Jean' }), item({ kind: 'comment', actorName: 'Jean' })]));
    expect(mail.text).toContain('Site : https://thecosmo.app/entreprise/projects?project=p1');
    expect(mail.text).toMatch(/- Devis · Vous a été confiée, Nouveau commentaire \(×2\) · Par Marie et Jean · 26 sept\.?,? 14:30/);
    expect(mail.html).toContain('href="https://thecosmo.app/entreprise/tasks?task=t1"');
  });

  it('K2 : une tâche commentée dix fois ne fait qu une ligne', () => {
    const mail = composeDigest(input(Array.from({ length: 10 }, () => item({ kind: 'comment' }))));
    expect(mail.html.match(/tasks\?task=t1/g)).toHaveLength(1);
  });
});

describe('K4 : « Attend votre réponse » puis « Pour information »', () => {
  const review = item({ kind: 'status_changed', statusTo: 'review', needsValidation: true, task: { id: 't2', name: 'Maquettes' } });
  const mention = item({ kind: 'mention', actorName: 'Sophie', task: { id: 't3', name: 'Gabarit' } });
  const mail = composeDigest(input([item(), review, mention]));

  it('les demandes d abord, avec leur bouton', () => {
    expect(mail.text.indexOf('ATTEND VOTRE RÉPONSE')).toBeGreaterThan(-1);
    expect(mail.text.indexOf('ATTEND VOTRE RÉPONSE')).toBeLessThan(mail.text.indexOf('POUR INFORMATION'));
    expect(mail.text).toContain('- Marie demande votre validation · Maquettes · Site');
    expect(mail.text).toContain('Valider : https://thecosmo.app/entreprise/tasks?task=t2');
    expect(mail.text).toContain('Répondre : https://thecosmo.app/entreprise/tasks?task=t3');
    expect(mail.subject).toBe('Acme : 2 demandes attendent votre réponse');
  });

  it('sans demande, pas de bandeau « Attend » ; une mention illisible reste une information', () => {
    const only = composeDigest(input([item({ kind: 'mention', task: null, project: null })]));
    expect(only.text).not.toMatch(/attend votre réponse|pour information/i);
    expect(only.text).toContain('- Vous avez été mentionné · Par Marie');
  });

  it('le croate accorde le nombre de demandes', () => {
    expect(digestSubject(input([review, mention], { locale: 'hr' }))).toBe('Acme: 2 zahtjeva čekaju vaš odgovor');
  });
});

describe('langue, fuseau, mise en forme', () => {
  it('heure dans le fuseau de l organisation, fuseau invalide : Paris', () => {
    const iso = '2026-09-26T12:30:00Z';
    expect(digestTime(iso, 'en', 'America/New_York')).toMatch(/08:30$/);
    expect(digestTime(iso, 'fr', 'Mars/Olympus')).toBe(digestTime(iso, 'fr', 'Europe/Paris'));
  });

  it('changement d heure : 7 h 30 UTC se lit 9 h 30 l été, 8 h 30 l hiver', () => {
    expect(digestTime('2026-10-24T07:30:00Z', 'fr', 'Europe/Paris')).toMatch(/09:30$/);
    expect(digestTime('2026-10-26T07:30:00Z', 'fr', 'Europe/Paris')).toMatch(/08:30$/);
  });

  it('sujet quotidien accordé et langue inconnue en français', () => {
    const daily = (n: number) => digestSubject(input(Array.from({ length: n }, () => item()), { mode: 'daily', locale: 'hr' }));
    expect(daily(1)).toBe('Vaš sažetak za Acme: 1 nepročitana obavijest');
    expect(daily(3)).toBe('Vaš sažetak za Acme: 3 nepročitane obavijesti');
    expect(daily(5)).toBe('Vaš sažetak za Acme: 5 nepročitanih obavijesti');
    expect(digestSubject(input([item()], { mode: 'daily', locale: 'en' }))).toBe('Your Acme summary: 1 unread notification(s)');
    expect(toDigestLocale('de')).toBe('fr');
    expect(toDigestLocale('hr')).toBe('hr');
  });

  it('un nom hostile est échappé en HTML et ne casse pas le sujet', () => {
    const name = '<img src=x onerror=alert(1)>\r\nBcc: a@b.c';
    const mail = composeDigest(input([item({ task: { id: 't1', name }, project: { id: 'p1', name: '"><a href=x>' } })]));
    expect(mail.html).not.toContain('<img src=x');
    expect(mail.html).not.toContain('<a href=x>');
    expect(mail.html).toContain('&lt;img');
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });

  it('un lien non https n est jamais émis', () => {
    const mail = composeDigest(input([item()], { appUrl: 'javascript:alert(1)//' }));
    expect(mail.html).not.toContain('href="javascript:');
  });

  it('au-delà du plafond, le reste est compté et renvoyé à l application', () => {
    const many = Array.from({ length: MAX_INFO_LINES + 7 }, (_, i) => item({ task: { id: `t${i}`, name: `T${i}` } }));
    expect(composeDigest(input(many)).text).toContain('7 de plus dans l\'application');
  });

  it('les liens sont ceux de l application', () => {
    expect(taskUrl(APP, 't1')).toBe(APP + buildOrgLink('tasks', { task: 't1' }));
    expect(projectUrl(APP, 'p1')).toBe(APP + buildOrgLink('projects', { project: 'p1' }));
  });
});

const member = (user_id: string, over: Partial<AccessSnapshot['members'][number]> = {}) => ({
  user_id, role: 'member', suspended_at: null, access_expires_at: null, ...over,
});
const snapshot: AccessSnapshot = {
  members: [
    member('admin', { role: 'admin' }), member('dev'), member('direct'), member('assoc'),
    member('out', { suspended_at: '2026-01-01T00:00:00Z' }),
    member('expired', { role: 'admin', access_expires_at: '2026-01-01T00:00:00Z' }),
  ],
  teamMembers: [{ team_id: 'dev-team', user_id: 'dev' }, { team_id: 'mkt', user_id: 'assoc' }],
  projects: [{ id: 'open', team_id: null }, { id: 'closed', team_id: 'dev-team' }],
  projectTeams: [{ project_id: 'closed', team_id: 'mkt' }],
  projectMembers: [{ project_id: 'closed', user_id: 'direct' }],
};

describe('droits au moment de l envoi', () => {
  const read = (u: string) => [...readableProjectIds(u, snapshot, NOW)].sort();

  it('admin, équipe, équipe associée, membre direct', () => {
    for (const u of ['admin', 'dev', 'direct', 'assoc']) expect(read(u), u).toEqual(['closed', 'open']);
  });

  it('suspendu, expiré, inconnu : rien, même admin ou projet ouvert à tous', () => {
    for (const u of ['out', 'expired', 'inconnu']) expect(read(u), u).toEqual([]);
  });

  it('sans équipe : le projet ouvert seulement', () => {
    const s = { ...snapshot, teamMembers: [], projectMembers: [] };
    expect([...readableProjectIds('dev', s, NOW)]).toEqual(['open']);
  });
});

describe('des notifications aux lignes d un destinataire', () => {
  const row = (id: string, user_id: string, kind: string): DigestSourceRow => ({
    notification_id: id, user_id, kind, actor_name: 'Marie', created_at: '2026-12-27T10:00:00Z',
  });
  const task = (id: string, over = {}) => ({
    id, name: `Secret ${id}`, project_id: 'closed', status: 'review', validator_id: 'dev', deleted_at: null, ...over,
  });
  const ctx: DigestContext = {
    refs: new Map([
      ['n1', { id: 'n1', task_id: 'a', project_id: null, meta: { to: 'review' } }],
      ['n2', { id: 'n2', task_id: 'trash', project_id: null, meta: null }],
      ['n3', { id: 'n3', task_id: null, project_id: 'closed', meta: { health: 'off_track' } }],
      ['n4', { id: 'n4', task_id: null, project_id: null, meta: null }],
    ]),
    tasks: new Map([['a', task('a')], ['trash', task('trash', { deleted_at: '2026-12-01T00:00:00Z' })]]),
    projects: new Map([['closed', { id: 'closed', name: 'Projet secret', team_id: 'dev-team' }]]),
    access: { ...snapshot, members: [...snapshot.members, member('stranger')] },
  };
  const rows = (u: string) => [row('n1', u, 'status_changed'), row('n2', u, 'comment'), row('n3', u, 'project_at_risk'), row('n4', u, 'org_removed')];
  const everything = (u: string) => composeDigest(input(buildItems(rows(u), ctx, NOW).items));

  it('le validateur voit la tâche et la demande ; la corbeille n est pas nommée', () => {
    const { items } = buildItems(rows('dev'), ctx, NOW);
    expect(items[0]).toMatchObject({ needsValidation: true, task: { name: 'Secret a' }, project: { name: 'Projet secret' } });
    expect(items[1]).toMatchObject({ task: null, project: null });
    expect(items[2]).toMatchObject({ project: { id: 'closed' }, health: 'off_track' });
  });

  it('sans accès au projet : ni nom de tâche, ni nom de projet, ni lien vers eux', () => {
    const mail = everything('stranger');
    expect(mail.text + mail.html + mail.subject).not.toMatch(/secret|task=|project=/i);
    expect(buildItems(rows('stranger'), ctx, NOW).ids).toEqual(['n1', 'n2', 'n3', 'n4']);
  });

  it('suspendu : seul l avis de retrait part, le reste n est pas marqué envoyé', () => {
    const built = buildItems(rows('out'), ctx, NOW);
    expect(built.ids).toEqual(['n4']);
    expect(everything('out').text).not.toMatch(/secret|Marie/i);
  });

  it('une validation déjà rendue n est plus demandée', () => {
    const done = { ...ctx, tasks: new Map([['a', task('a', { status: 'done' })]]) };
    expect(buildItems(rows('dev'), done, NOW).items[0].needsValidation).toBe(false);
  });
});

describe('refus 409 du fournisseur', () => {
  const run = async (...answers: Response[]) => {
    const waits: number[] = [];
    let calls = 0;
    const outcome = await sendDigest(async () => answers[calls++], async (ms) => waits.push(ms));
    return { outcome, calls, waited: waits.length };
  };
  // Une réponse ne se lit qu'une fois : une neuve à chaque essai.
  const ok = () => new Response('{}', { status: 200 });
  const refus = (status: number, name: string | null) => new Response(name ? JSON.stringify({ name }) : 'illisible', { status });

  it('clé déjà servie avec un autre contenu : parti, à noter, sans nouvel essai', async () => {
    expect(await run(refus(409, 'invalid_idempotent_request'))).toEqual({ outcome: 'already_sent', calls: 1, waited: 0 });
  });

  it('envoi en cours : un nouvel essai après une attente, puis un échec', async () => {
    const busy = () => refus(409, 'concurrent_idempotent_requests');
    expect(await run(busy(), ok())).toEqual({ outcome: 'sent', calls: 2, waited: 1 });
    expect(await run(busy(), refus(409, 'invalid_idempotent_request'))).toMatchObject({ outcome: 'already_sent', calls: 2 });
    expect(await run(busy(), busy())).toEqual({ outcome: 'failed', calls: 2, waited: 1 });
  });

  it('tout autre refus est un échec, 409 inconnu compris', async () => {
    for (const r of [refus(409, 'resource_locked'), refus(409, null), refus(429, 'invalid_idempotent_request'), refus(500, null)]) {
      expect(await run(r)).toEqual({ outcome: 'failed', calls: 1, waited: 0 });
    }
    expect((await run(ok())).outcome).toBe('sent');
  });
});

describe('lectures', () => {
  const fake = (pages: (table: string) => { data: unknown[] | null; error: unknown }): MailDb => ({
    from: (table: string) => {
      const q = {
        select: () => q, in: () => q, eq: () => q, order: () => q,
        range: async (from: number) => {
          const r = pages(table);
          return { error: r.error, data: r.data?.slice(from, from + 1000) ?? null };
        },
      };
      return q;
    },
  });

  it('lit toutes les pages et ne demande rien pour une liste vide', async () => {
    const big = Array.from({ length: 1500 }, (_, i) => ({ id: String(i) }));
    expect(await selectIn(fake(() => ({ data: big, error: null })), 't', 'id', 'id', ['x'])).toHaveLength(1500);
    expect(await selectIn(fake(() => ({ data: big, error: null })), 't', 'id', 'id', [])).toEqual([]);
  });

  it('une lecture en échec lève : on n envoie pas plutôt que de deviner', async () => {
    await expect(loadAccess(fake(() => ({ data: null, error: { code: '08006' } })), 'o', ['u'], [])).rejects.toThrow();
  });
});
