// ═══════════════════════════════════════════════════════════════════
// E-mails programmés (K1 lundi, J3 rapport) : horaire, chiffres, droits,
// texte, désinscription. Les points d'entrée attendent dans
// `supabase/functions-differees/` : leurs refus sont vérifiés sur la source par
// `org-edge-functions.guard.test.ts`.
// ═══════════════════════════════════════════════════════════════════
import { describe, it, expect } from 'vitest';
import { isProjectAtRisk as appIsProjectAtRisk } from './components/organization/project-risk.helpers';
import { loadPercent as appLoadPercent, weekLoad } from './components/organization/my-work.helpers';
import type { TeamTask } from './modules/team-projects';
import { addDays, duePeriod, zonedDayStart } from '../supabase/functions/_shared/org-schedule';
import {
  composeMonday, isProjectAtRisk, loadPercent, summarizeMonday, weekMinutes,
  type MondayData, type MondayProject, type MondayTask,
} from '../supabase/functions/_shared/org-monday';
import { canReceiveReport, composeReport, summarizeReport, type ReportDay } from '../supabase/functions/_shared/org-report-mail';
import {
  claimKey, digestMailKey, dueSubscriptions, scheduledMailKey, sendClaimed, shuffled, windowClosing,
} from '../supabase/functions/_shared/org-mail-send';
import unsubscribe from '../supabase/functions-differees/vercel-unsubscribe';

const PARIS = 'Europe/Paris';
const at = (iso: string) => Date.parse(iso);

describe('horaire : lundi 7 h 30, heure de l organisation', () => {
  it('été, hiver et lendemain du changement d heure', () => {
    // Paris : UTC+2 jusqu'au 25 octobre 2026, UTC+1 ensuite.
    expect(duePeriod('monday', at('2026-10-19T05:30:00Z'), PARIS)?.key).toBe('W:2026-10-12');
    expect(duePeriod('monday', at('2026-10-19T05:29:00Z'), PARIS)).toBeNull();
    expect(duePeriod('monday', at('2026-10-26T06:30:00Z'), PARIS)?.key).toBe('W:2026-10-19');
    expect(duePeriod('monday', at('2026-10-26T06:29:00Z'), PARIS)).toBeNull();
  });

  it('la fenêtre ferme à midi et ne s ouvre que le lundi local', () => {
    expect(duePeriod('monday', at('2026-12-28T11:00:00Z'), PARIS)).toBeNull();
    expect(duePeriod('monday', at('2026-12-29T07:00:00Z'), PARIS)).toBeNull();
    // Lundi à Auckland alors qu'il est dimanche en UTC.
    expect(duePeriod('monday', at('2026-12-27T19:00:00Z'), 'Pacific/Auckland')?.key).toBe('W:2026-12-21');
    expect(duePeriod('monday', at('2026-12-28T07:00:00Z'), 'Mars/Olympus')?.key).toBe('W:2026-12-21');
  });

  it('périodes : semaine passée entière, mois passé entier', () => {
    expect(duePeriod('report_weekly', at('2026-12-28T07:00:00Z'), PARIS)).toEqual({ key: 'W:2026-12-21', from: '2026-12-21', to: '2026-12-27' });
    expect(duePeriod('report_monthly', at('2027-03-01T07:00:00Z'), PARIS)).toEqual({ key: 'M:2027-02', from: '2027-02-01', to: '2027-02-28' });
    expect(duePeriod('report_monthly', at('2027-03-02T07:00:00Z'), PARIS)).toBeNull();
  });

  it('minuit local, même le jour du changement d heure', () => {
    expect(new Date(zonedDayStart('2026-10-25', PARIS)).toISOString()).toBe('2026-10-24T22:00:00.000Z');
    expect(new Date(zonedDayStart('2026-10-26', PARIS)).toISOString()).toBe('2026-10-25T23:00:00.000Z');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('les chiffres sont ceux de l application', () => {
  const now = new Date('2026-12-28T12:00:00');
  const today = '2026-12-28';

  it('« projet à risque » : même verdict que project-risk.helpers', () => {
    for (const health of [null, 'on_track', 'at_risk', 'off_track'] as const)
      for (const status of ['active', 'done'] as const)
        for (const due of [null, '2026-12-27', '2026-12-28'])
          for (const [open, overdue] of [[0, 0], [1, 1], [5, 1], [6, 1], [10, 2]])
            expect(isProjectAtRisk({ health, status, due_date: due }, { open, overdue }, today), `${health} ${status} ${due} ${open}/${overdue}`)
              .toBe(appIsProjectAtRisk({ health, status, dueDate: due ?? undefined }, { open, overdue }, now));
  });

  it('charge sur 35 h : mêmes minutes et même pourcentage que weekLoad', () => {
    const tasks = ['', '2026-12-01', today, '2027-01-03', '2027-01-04'].map((deadline, i) => ({ deadline, estimatedTime: 100 + i }));
    const app = weekLoad(tasks as TeamTask[], now).minutes;
    expect(weekMinutes(tasks.map((t) => ({ deadline: t.deadline || null, estimated_time: t.estimatedTime })), today)).toBe(app);
    expect(app).toBe(306);
    expect(loadPercent(2458)).toBe(appLoadPercent(2458));
  });
});

const task = (over: Partial<MondayTask> & { id: string }): MondayTask => ({
  name: over.id, project_id: 'int', status: 'todo', completed: false, completed_at: null,
  deadline: null, estimated_time: null, assignee_ids: [], validator_id: null, ...over,
});
const project = (over: Partial<MondayProject> & { id: string }): MondayProject => ({
  name: over.id, status: 'active', health: null, due_date: null, ...over,
});
const data: MondayData = {
  projects: [project({ id: 'int', name: 'Interne', health: 'off_track', health_updated_at: '2026-12-23T09:00:00Z' }), project({ id: 'ok', name: 'Site' })],
  tasks: [
    task({ id: 'audit', name: 'Audit WCAG', assignee_ids: ['boss'] }),
    task({ id: 'attend', assignee_ids: ['jean'], deadline: '2026-12-30', estimated_time: 2460 }),
    task({ id: 'maq', name: 'Maquettes', status: 'review', validator_id: 'boss' }),
    task({ id: 'fini', completed: true, completed_at: '2026-12-22T10:00:00Z' }),
    task({ id: 'avant', completed: true, completed_at: '2026-12-15T10:00:00Z' }),
    task({ id: 'avant2', completed: true, completed_at: '2026-12-16T10:00:00Z' }),
    task({ id: 'ailleurs', project_id: 'archive', status: 'review', validator_id: 'boss' }),
  ],
  dependencies: [{ task_id: 'attend', depends_on_id: 'audit' }],
  members: [{ userId: 'jean', name: 'Jean' }, { userId: 'boss', name: 'Axel' }],
  joinRequests: [{ id: 'j1', name: 'Lucas' }],
  mentions: [{ taskId: 'maq', actorName: null }, { taskId: 'maq', actorName: null }, { taskId: 'ailleurs', actorName: null }],
};
const period = { key: 'W:2026-12-21', from: '2026-12-21', to: '2026-12-27' };
const summary = summarizeMonday('boss', data, period, '2026-12-28', PARIS);

describe('K1 : le point du lundi', () => {
  it('semaine, décisions, projets, charge ; les projets archivés ne comptent pas', () => {
    expect(summary).toMatchObject({ done: 1, doneBefore: 2, onTrack: 1 });
    expect(summary.decisions.map((d) => d.kind)).toEqual(['blocking', 'review', 'join', 'mention']);
    expect(summary.atRisk).toEqual([{ id: 'int', name: 'Interne', offTrack: true }]);
    expect(summary.overloaded).toEqual([{ name: 'Jean', percent: 117 }]);
  });

  const mail = (locale: string) => composeMonday({ orgName: 'Nova', summary, locale, appUrl: 'https://thecosmo.app', unsubscribeUrl: 'https://thecosmo.app/api/unsubscribe?token=x' });

  it('sujet, texte et désinscription en fr, en, hr', () => {
    expect(mail('fr').subject).toBe('Nova : 4 décisions vous attendent, Interne dérape');
    expect(mail('fr').text).toContain('1 tâche terminée, 1 de moins que la précédente.');
    expect(mail('fr').text).toContain('Jean est à 117 % de sa capacité de 35 h');
    expect(mail('fr').text).toContain('Ne plus recevoir : https://thecosmo.app/api/unsubscribe?token=x');
    expect(mail('en').subject).toBe('Nova: 4 decisions are waiting for you, Interne is slipping');
    expect(mail('hr').subject).toBe('Nova: 4 odluke vas čekaju, Interne kasni');
  });

  it('les noms sont échappés', () => {
    const hostile = composeMonday({
      orgName: '<b>x</b>', locale: 'fr', appUrl: 'https://a.test', unsubscribeUrl: 'https://a.test/u',
      summary: { ...summary, overloaded: [{ name: '<script>', percent: 200 }] },
    });
    expect(hostile.html).not.toMatch(/<script>|<b>x/);
  });
});

describe('J3 : rapport programmé', () => {
  const NOW = at('2026-12-28T07:00:00Z');
  const who = (role: string, over = {}) => ({
    userId: 'u', member: { role, suspended_at: null, access_expires_at: null }, teamId: null as string | null, isLead: false, teamCreatedBy: null as string | null, ...over,
  });

  it('droit : admin partout ; responsable ou créateur pour SON équipe ; personne d autre', () => {
    expect(canReceiveReport(who('admin'), NOW)).toBe(true);
    expect(canReceiveReport(who('member'), NOW)).toBe(false);
    expect(canReceiveReport(who('member', { isLead: true }), NOW)).toBe(false);
    expect(canReceiveReport(who('member', { teamId: 't', isLead: true }), NOW)).toBe(true);
    expect(canReceiveReport(who('member', { teamId: 't', teamCreatedBy: 'u' }), NOW)).toBe(true);
    expect(canReceiveReport(who('admin', { member: { role: 'admin', suspended_at: '2026-01-01', access_expires_at: null } }), NOW)).toBe(false);
    expect(canReceiveReport(who('admin', { member: null }), NOW)).toBe(false);
  });

  const day = (id: string, after: number): ReportDay => ({
    payload: {
      tasks: [{ id, byId: 'm', projectId: 'p', projectName: 'Site' }],
      krs: [{ id: 'k', before: 1, after }],
      events: [{ title: 'Entretien confidentiel' }],
    },
  });
  const sum = summarizeReport([day('a', 2), day('b', 1)]);

  it('agrège sans doublon et ne porte aucun titre de tâche ni d événement', () => {
    expect(sum).toMatchObject({ daysCovered: 2, tasks: 2, people: 1, events: 2, krsMoved: 1, projects: [{ name: 'Site', done: 2 }] });
    const mail = composeReport({
      orgName: 'Nova', teamName: 'Produit', kind: 'report_weekly', period, summary: sum, locale: 'fr',
      appUrl: 'https://thecosmo.app', unsubscribeUrl: 'https://thecosmo.app/api/unsubscribe?token=x',
    });
    expect(mail.subject).toBe('Nova : Équipe Produit, du 21 décembre au 27 décembre');
    expect(mail.text).toContain('Tâches terminées : 2');
    expect(mail.text).toContain('Journées disponibles dans la période : 2.');
    expect(mail.text).not.toContain('confidentiel');
  });
});

describe('désinscription', () => {
  const url = 'https://thecosmo.app/api/unsubscribe';
  const token = '8b1f0b7e-2c2a-4a55-9d0f-3a0a7f6f9c11';

  it('GET ne supprime rien, un jeton malformé est refusé, rien de l URL n est rendu', async () => {
    const ok = await unsubscribe(new Request(`${url}?token=${token}&lang=hr`));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain('<form method="post">');
    const bad = await unsubscribe(new Request(`${url}?token=<script>&lang=<script>`));
    expect(bad.status).toBe(400);
    expect(await bad.text()).not.toContain('<script>');
  });

  it('sans adresse de base, le POST échoue et le dit : jamais un faux succès', async () => {
    const res = await unsubscribe(new Request(`${url}?token=${token}`, { method: 'POST' }));
    expect(res.status).toBe(503);
  });
});

describe('une seule fois', () => {
  const run = async (send: () => Promise<{ ok: boolean; status: number }>, prepare: () => Promise<string | null> = async () => 'm') => {
    const done: string[] = [];
    const step = (name: string) => async () => { done.push(name); };
    const outcome = await sendClaimed({ prepare, send, release: step('release'), markSent: step('sent'), markSkipped: step('skipped') });
    return { outcome, done };
  };
  const answers = (status: number) => async () => ({ ok: status < 300, status });

  it('délai dépassé ou coupure : la réservation reste', async () => {
    expect(await run(async () => { throw new Error('timeout'); })).toEqual({ outcome: 'failed', done: [] });
    expect(await run(answers(409))).toEqual({ outcome: 'failed', done: [] });
  });

  it('refus net ou erreur avant l appel : la réservation est rendue', async () => {
    expect(await run(answers(422))).toEqual({ outcome: 'failed', done: ['release'] });
    expect(await run(answers(200), async () => { throw new Error('read'); })).toEqual({ outcome: 'failed', done: ['release'] });
  });

  it('envoyé, ou rien à dire : deux traces distinctes', async () => {
    expect(await run(answers(200))).toEqual({ outcome: 'sent', done: ['sent'] });
    expect(await run(answers(200), async () => null)).toEqual({ outcome: 'skipped', done: ['skipped'] });
  });

  it('clés stables, moins de 256 caractères', async () => {
    expect(scheduledMailKey('s', 'W:2026-12-21')).toBe('s:W:2026-12-21');
    const key = await digestMailKey('o', 'u', ['b', 'a']);
    expect(key).toBe(await digestMailKey('o', 'u', ['a', 'b']));
    expect(key).not.toBe(await digestMailKey('o', 'u', ['a']));
    expect(key.length).toBeLessThan(256);
  });
});

describe('qui servir à ce passage', () => {
  const NOW = at('2026-12-28T07:00:00Z'); // lundi 8 h à Paris
  const row = (id: string, created_at: string) => ({ id, kind: 'monday' as const, created_at });
  const ids = (claimed: string[] = []) => dueSubscriptions(
    [row('old', '2026-12-01T00:00:00Z'), row('before', '2026-12-28T06:29:00Z'), row('after', '2026-12-28T06:31:00Z')],
    new Set(claimed), NOW, () => PARIS,
  ).map((d) => d.sub.id);

  it('pas un abonnement posé après 7 h 30, ni une période déjà réservée', () => {
    expect(ids()).toEqual(['old', 'before']);
    expect(ids([claimKey('old', 'W:2026-12-21')])).toEqual(['before']);
  });

  it('au-delà du plafond, l ordre change d un passage à l autre et ne perd personne', () => {
    expect(shuffled([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
    expect(shuffled([1, 2, 3], () => 0.999)).toEqual([1, 2, 3]);
    expect(windowClosing(at('2026-12-28T10:32:00Z'), PARIS)).toBe(true);
    expect(windowClosing(NOW, PARIS)).toBe(false);
  });
});
