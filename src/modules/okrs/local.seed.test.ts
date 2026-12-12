import { describe, expect, it } from 'vitest';
import { createDemoOkrs } from './local.seed';
import { recalcProgress } from './progress';

// La démo stocke `progress` à la main : il doit égaler le calcul depuis les
// résultats clés, sinon le profil (valeur stockée) et « Votre activité »
// (valeur recalculée) affichent deux chiffres pour le même OKR.
describe('OKR de démo', () => {
  it.each(createDemoOkrs().map((o) => [o.title, o] as const))('%s : progression stockée = calculée', (_title, okr) => {
    const { progress, completed } = recalcProgress(okr.keyResults);
    expect(okr.progress).toBe(progress);
    expect(okr.completed).toBe(completed);
  });
});
