import { test, expect, navTo } from './fixtures';
import type { Page } from '@playwright/test';

/**
 * Guide entreprise (mode démo, org « Nova Studio ») : une démo ouvre le
 * formulaire VIDE et n'écrit rien. Desktop : le guide s'ouvre par Paramètres,
 * rubrique Aide, onglet Guide ; sur mobile, par la feuille « Plus ».
 */

// Clé `cosmo_*` qui change légitimement pendant le parcours, exclue NOMMÉMENT :
// - `cosmo_last_visited_page` : la démo navigue vers `/entreprise/teams` pour ouvrir le
//   formulaire, et cette clé mémorise la dernière route visitée. Ce n'est pas une donnée.
const IGNORED_KEYS = new Set(['cosmo_last_visited_page']);

async function snapshotCosmoStorage(page: Page): Promise<Record<string, string>> {
  return page.evaluate((ignored) => {
    return Object.fromEntries(
      Object.entries(localStorage).filter(([k]) => k.startsWith('cosmo_') && !ignored.includes(k)),
    );
  }, [...IGNORED_KEYS]);
}

test.describe('Guide entreprise (démo)', () => {
  test.describe.configure({ timeout: 120_000 });

  test('une démo ouvre le formulaire sans rien écrire', async ({ demoPage: page, viewport }) => {
    test.skip((viewport?.width ?? 0) < 768, 'menu du compte, Paramètres, Aide : desktop uniquement');

    await navTo(page, /entreprise/i, /\/entreprise/);
    await expect(page.getByRole('heading', { name: /nova studio/i })).toBeVisible({ timeout: 15_000 });

    // La démo SÈME ses données à la première lecture (équipes, rôles) : prises
    // avant, elles passaient pour des écritures du guide (run 38788554320). La
    // page Équipes lit les quatre ; on attend qu'elles existent avant l'instantané.
    await page.goto('/entreprise/teams');
    await page.waitForFunction(
      (keys) => keys.every((k) => localStorage.getItem(k) !== null),
      ['cosmo_org_teams', 'cosmo_org_team_members', 'cosmo_org_roles', 'cosmo_org_member_roles'],
      { timeout: 15_000 },
    );
    // Les absences ne sont lues (donc semées) que par le choix des membres d'un
    // formulaire : on l'ouvre une fois ici, sinon le semis du formulaire ouvert
    // par le guide passerait pour une écriture.
    await page.getByRole('button', { name: /^ajouter une équipe$/i }).filter({ visible: true }).first().click();
    await page.waitForFunction(() => localStorage.getItem('cosmo_org_absences') !== null, undefined, { timeout: 15_000 });
    await page.goto('/entreprise');
    await expect(page.getByRole('heading', { name: /nova studio/i })).toBeVisible({ timeout: 15_000 });

    await page.locator('[data-org-sidebar]').getByRole('button', { name: /compte/i }).click();
    // L'entrée du guide a quitté ce menu pour Paramètres, rubrique Aide, onglet Guide (dfe2e997e).
    await page.getByRole('menuitem', { name: /^paramètres$/i }).click();
    await page.getByRole('button', { name: /^guide$/i }).filter({ visible: true }).click();
    const openGuide = page.getByRole('button', { name: /guide de l.entreprise/i });
    await expect(openGuide).toBeVisible();
    // Quitter l'Entreprise pour Paramètres pose l'horodatage de visite de l'org
    // (`markOrgSeen`) : l'instantané se prend après, juste avant le guide. Tout ce
    // que le guide écrirait, horodatage compris, reste une différence.
    const before = await snapshotCosmoStorage(page);
    await openGuide.click();
    // Les catégories du tiroir sont repliées à l'ouverture depuis `c7051e19` :
    // l'action n'existe pas dans l'arbre tant que sa catégorie n'est pas dépliée.
    await page.getByRole('button', { name: /équipes et membres/i, expanded: false }).click();
    await page.getByRole('button', { name: /^créer une équipe$/i }).click();
    await expect(page.locator('[data-guide-id="team-form-name"]')).toBeVisible({ timeout: 10_000 });

    await page.keyboard.press('Escape');
    await expect(page.getByRole('toolbar')).toHaveCount(0);

    expect(await snapshotCosmoStorage(page)).toEqual(before);
  });
});
