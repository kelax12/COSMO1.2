// @vitest-environment jsdom
// Compte rendu et brouillon de la revue.
import { beforeEach, describe, expect, it } from 'vitest';
import { composeReport } from './weekly-review-report';
import { draftScope, readDraft, writeDraft, type ReviewDecision } from './weekly-review-draft';
import { purgeAllLocalCache } from '@/modules/auth/session-cache';

const more = (n: number) => `et ${n} autres`;
const decision: ReviewDecision = {
  taskId: 't1', name: 'Rétro', kind: 'abandoned', previous: { assigneeIds: ['u1'], deadline: '2026-07-01' },
};

describe('composeReport', () => {
  it('ne montre pas une section vide', () => {
    const text = composeReport('Semaine', [{ title: 'A', lines: ['- un'] }, { title: 'B', lines: [] }], more);
    expect(text).toBe('Semaine\n\nA\n- un');
  });

  it('tient dans la borne de la base en disant ce qui manque', () => {
    const lines = Array.from({ length: 200 }, (_, i) => `- tâche numéro ${i} avec un nom assez long`);
    const text = composeReport('Semaine', [{ title: 'Décisions', lines: ['- gardée'] }, { title: 'Reste', lines }], more);
    expect(text.length).toBeLessThanOrEqual(2000);
    expect(text).toContain('- gardée');
    expect(text).toMatch(/et \d+ autres$/);
  });
});

describe('brouillon de la revue', () => {
  beforeEach(() => localStorage.clear());

  it('survit au départ de la page, par périmètre', () => {
    writeDraft('o', 'u', 'team:x', { decisions: [decision], text: null });
    expect(readDraft('o', 'u', 'team:x').decisions).toEqual([decision]);
    expect(readDraft('o', 'u', 'base').decisions).toEqual([]);
    expect(draftScope('o', 'u')).toBe('team:x');
    expect(draftScope('o', 'autre')).toBeNull();
  });

  it('un brouillon vidé disparaît, un brouillon de plus de sept jours aussi', () => {
    writeDraft('o', 'u', 'base', { decisions: [], text: 'ma note' });
    expect(readDraft('o', 'u', 'base', Date.now() + 8 * 86_400_000).text).toBeNull();
    writeDraft('o', 'u', 'base', { decisions: [], text: null });
    expect(draftScope('o', 'u')).toBeNull();
  });

  it('la déconnexion l’efface de l’appareil', () => {
    writeDraft('o', 'u', 'base', { decisions: [decision], text: null });
    purgeAllLocalCache();
    expect(localStorage.length).toBe(0);
  });

  it('ignore et supprime une valeur illisible', () => {
    localStorage.setItem('cosmo_weekly_review_draft_v1:o:u:base', '{pas du json');
    expect(readDraft('o', 'u', 'base').decisions).toEqual([]);
    expect(localStorage.length).toBe(0);
  });
});
