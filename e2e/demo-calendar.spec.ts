import type { Locator, Page } from '@playwright/test';
import { test, expect, navTo, openOrgSection } from './fixtures';

/**
 * ═══════════════════════════════════════════════════════════════════
 * C-27 — le calendrier COSMO sur ses six surfaces
 * ═══════════════════════════════════════════════════════════════════
 *
 * Le 2026-08-30, le calendrier maison a remplacé le picker natif du navigateur
 * sur six surfaces (cf. `docs/UI-PATTERNS.md`). Le remplacement a été vérifié
 * **à la main**, une fois, et rien ne l'a plus jamais regardé : une des six
 * pouvait redevenir un `input[type=date]` sans qu'aucun test ne bouge.
 *
 * Ce que ces cas mesurent, surface par surface :
 *  • le calendrier COSMO s'ouvre — sa rangée de raccourcis ET sa grille ;
 *  • aucun `input[type=date]` ne subsiste dans la surface ouverte.
 *
 * ⚠️ Les DEUX pickers natifs d'`EventModalForm` ne sont PAS couverts, et c'est
 * volontaire : sur téléphone, la roue système vaut mieux que n'importe quel
 * calendrier maison. Un test qui les compterait comme un défaut ferait
 * pression pour supprimer un arbitrage rendu.
 *
 * S'y ajoutent deux propriétés que la surface seule ne dit pas :
 *  • `minDate` sur le report en masse — sans elle on reporte une tâche en
 *    retard VERS HIER ;
 *  • les flèches déplacent le focus dans la grille — le défaut React 18 /
 *    `forwardRef` qui a rendu `CalendarDayButton` muet au clavier.
 */

/** Rangée de raccourcis : `role="group"` nommé, propre au calendrier COSMO. */
const PRESETS = /raccourcis de date/i;

/**
 * Le calendrier COSMO est ouvert, et le picker natif a bien disparu.
 *
 * ❌ Ne jamais se contenter de la grille : `input[type=date]` ouvre lui aussi
 * une grille, celle du navigateur, hors du DOM. Ce qui distingue les deux ici,
 * c'est la rangée de raccourcis — elle n'existe que dans le nôtre.
 */
async function expectCosmoCalendar(page: Page, surface: Locator): Promise<void> {
  await expect(page.getByRole('group', { name: PRESETS })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('grid').filter({ visible: true }).first()).toBeVisible();
  await expect(surface.locator('input[type="date"]')).toHaveCount(0);
}

/**
 * « Aujourd'hui » tel que le NAVIGATEUR le voit, jamais le processus de test.
 *
 * 🔴 C'est la correction de C-72, et le défaut qu'elle ferme n'était PAS dans
 * le produit. Ce fichier calculait le jour avec `new Date()` côté Node, alors
 * que `playwright.config.ts` fait tourner le navigateur en `Europe/Paris`. Sur
 * le runner CI, qui est en UTC, les deux tombent sur des jours différents
 * **entre 22 h et minuit UTC** : le test réclamait alors que la case du 11 soit
 * ouverte pendant que l'application, déjà le 12, la refusait à juste titre.
 * Mesuré : vert le 2026-09-10 à 21:53 UTC (23:53 à Paris, même jour), rouge le
 * 2026-09-11 à 22:12 UTC (00:12 à Paris, jour suivant).
 *
 * ❌ Ne jamais comparer une date calculée dans le processus de test à une date
 * calculée dans la page : ce sont deux horloges, et le CI n'a pas la nôtre.
 */
async function browserDayKey(page: Page, offsetDays = 0): Promise<string> {
  return page.evaluate((offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toLocaleDateString('en-CA');
  }, offsetDays);
}

/**
 * La borne du report en masse : hier refusé, aujourd'hui ouvert.
 *
 * Extraite pour être rejouée sous des fuseaux navigateur volontairement
 * éloignés — cf. le témoin en bas de fichier.
 */
async function assertBulkSnoozeFloor(page: Page): Promise<void> {
  await navTo(page, /to ?do|tâches|tasks/i, /\/tasks/);
  // L'URL change avant que la page Tâches (lazy) soit peinte : le tableau de
  // bord, encore à l'écran, porte lui aussi un « Tout replanifier », et le clic
  // restait accroché à ce bouton devenu caché.
  await expect(page.getByRole('heading', { level: 1, name: /^tâches$/i })).toBeVisible({
    timeout: 30_000,
  });

  const rescheduleAll = page
    .getByRole('button', { name: /tout replanifier/i })
    .filter({ visible: true })
    .first();
  await expect(rescheduleAll).toBeVisible({ timeout: 15_000 });
  await rescheduleAll.click();
  await page.getByRole('menuitem', { name: /choisir une date/i }).click();

  const menu = page.getByRole('menu').filter({ visible: true }).first();
  await expectCosmoCalendar(page, menu);

  // 🔴 `minDate` : sans elle, on reporte une tâche EN RETARD vers hier. Le
  // jour d'hier doit donc être présent dans la grille et refusé.
  // On vise la case par sa DATE (`data-day`), jamais par son numéro : « 4 »
  // matche aussi le 14 et le 24. Et l'état désactivé de react-day-picker est
  // porté par `data-disabled`, pas par `aria-disabled`.
  const yesterdayCell = page.locator(`td[data-day="${await browserDayKey(page, -1)}"]`);
  if (await yesterdayCell.first().isVisible().catch(() => false)) {
    await expect(yesterdayCell.first()).toHaveAttribute('data-disabled', 'true');
  }
  // ⚠️ Le `if` ci-dessus n'est pas une échappatoire : le 1er du mois, hier
  // n'est pas dans la grille affichée. Le TÉMOIN est ici — aujourd'hui y est
  // toujours, et doit rester ACTIVÉ, sinon la borne aurait tout emporté et
  // l'assertion précédente serait vraie pour la mauvaise raison.
  const todayCell = page.locator(`td[data-day="${await browserDayKey(page)}"]`);
  await expect(todayCell.first()).toBeVisible();
  await expect(todayCell.first()).not.toHaveAttribute('data-disabled', 'true');
  // Et le raccourci « Aujourd'hui » reste proposé : la borne ne doit pas
  // vider la rangée de raccourcis.
  await expect(page.getByRole('button', { name: /^aujourd'hui$/i }).first()).toBeVisible();
}

/**
 * Ouvre la fiche de la première tâche de l'onglet Tâches d'entreprise.
 *
 * ⚠️ Le tableau s'ouvre GROUPÉ « Par priorité » depuis la fusion
 * tri/regroupement du 2026-09-27 : la première ligne est un en-tête de groupe,
 * qui se replie au clic au lieu d'ouvrir une fiche. On vise la cellule du NOM
 * d'une ligne de tâche (3e colonne ; l'en-tête de groupe n'en a qu'une).
 */
async function openFirstTeamTask(page: Page) {
  await page.locator('tbody tr td:nth-child(3)').filter({ visible: true }).first().click({ timeout: 15_000 });
  const dialog = page.getByRole('dialog', { name: /modifier la tâche/i });
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  return dialog;
}

/** Menu d'actions de la première tâche : `…` desktop ou « Options » mobile. */
async function openFirstRowMenu(page: Page): Promise<void> {
  const trigger = page
    .getByRole('button', { name: /^(actions pour (?!la liste )|options$)/i })
    .filter({ visible: true })
    .first();
  await trigger.click({ timeout: 10_000 });
}

/**
 * Menu d'actions de la première tâche PERSONNELLE du tableau. Une tâche reçue
 * (`sharedBy`) a ses dépendances en lecture seule : sans bouton d'ajout. Depuis
 * que l'ordre à priorité égale suit `createdAt` (627de068), la première ligne
 * de `/tasks` est une tâche reçue.
 */
async function openFirstOwnRowMenu(page: Page): Promise<void> {
  const trigger = page
    .locator('tbody tr')
    .filter({ hasNot: page.getByText(/Jean Martin|Marie Dupont/) })
    .getByRole('button', { name: /^actions pour (?!la liste )/i })
    .filter({ visible: true })
    .first();
  await trigger.click({ timeout: 10_000 });
}

test.describe('C-27 — le calendrier COSMO, surface par surface (démo)', () => {
  test.describe.configure({ timeout: 120_000 });

  // « Planifier » ouvre la modale d'événement préremplie depuis le 2026-10-29
  // (l'ancienne popup « Planifier dans l'agenda » est supprimée).
  test('surface 1 — « Planifier » (modale d’événement)', async ({ demoPage: page }) => {
    await navTo(page, /to ?do|tâches|tasks/i, /\/tasks/);
    await openFirstRowMenu(page);
    await page.getByRole('menuitem', { name: /^planifier$/i }).click();

    const dialog = page.getByRole('dialog', { name: /ajouter un événement/i });
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    // Le champ date affiche la date choisie, pas « date » : on vise le
    // déclencheur de popover (Radix pose `aria-haspopup="dialog"`).
    await dialog.locator('button[aria-haspopup="dialog"]').first().click();
    // ⚠️ Le calendrier de la modale d'événement n'a pas de rangée de
    // raccourcis, et la modale garde un `input[type=date]` (caché sous `md`,
    // roue système sur téléphone) : `expectCosmoCalendar` ne s'applique pas.
    // Une grille DANS le DOM suffit à prouver que ce n'est pas le picker
    // natif, qui dessine la sienne hors du DOM.
    await expect(page.getByRole('grid').filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
  });

  test('surface 2 — l’échéance de la popup de dépendances PERSONNELLES', async ({
    demoPage: page,
  }) => {
    await navTo(page, /to ?do|tâches|tasks/i, /\/tasks/);
    await openFirstOwnRowMenu(page);
    await page.getByRole('menuitem', { name: /^modifier$/i }).click();

    const taskDialog = page.getByRole('dialog', { name: /modifier la tâche/i });
    await expect(taskDialog).toBeVisible({ timeout: 10_000 });
    // ⚠️ « Dépendances » est un ONGLET de la modale depuis b2d79318 (avant :
    // une section repliée). Sans ce clic, le bouton d'ajout n'est pas rendu.
    await taskDialog.getByRole('tab', { name: /^dépendances/i }).click();
    await taskDialog.getByRole('button', { name: /ajouter une tâche bloquante/i }).click();

    const picker = page.getByRole('dialog', { name: /ajouter une dépendance/i });
    await expect(picker).toBeVisible({ timeout: 10_000 });
    // Le champ Échéance vit dans le mode « créer une tâche » de la popup.
    await picker.getByRole('button', { name: /^créer une tâche$/i }).click();
    await picker.getByRole('button', { name: /échéance|sélectionner une date/i }).first().click();
    await expectCosmoCalendar(page, picker);
  });

  test('surface 3 — le report en masse des tâches en retard borne à aujourd’hui', async ({
    demoPage: page,
  }) => {
    await assertBulkSnoozeFloor(page);
  });

  test('surface 4 — la deadline de la barre de sélection', async ({ demoPage: page }) => {
    await navTo(page, /to ?do|tâches|tasks/i, /\/tasks/);
    await page
      .getByRole('button', { name: /^sélectionner$/i })
      .filter({ visible: true })
      .first()
      .click();

    // Cocher une tâche : sans sélection, « Plus d'actions » reste DÉSACTIVÉ.
    //
    // ✅ Le contournement par POSITION qui vivait ici est parti le 2026-09-12
    // avec le défaut qu'il tracait (C-55). La case de sélection du tableau
    // desktop n'avait aucun nom accessible, aucun rôle et aucun état : elle
    // porte maintenant `role="checkbox"` et un nom qui dit ce qu'elle FAIT
    // (sélectionner, pas terminer). Le test la désigne donc par son nom, comme
    // une personne au lecteur d'écran la trouverait.
    //
    // ⚠️ Le nom dépend du MODE : « Sélectionner « … » » en mode sélection,
    // « Ajouter à la liste » quand la même case sert à ranger dans une liste.
    // Les deux sont acceptés ici — c'est la même commande, pas le même geste.
    await page
      .getByRole('checkbox', { name: /^s[ée]lectionner\s+[«"]/i })
      .or(page.getByRole('button', { name: /^ajouter à la liste$/i }))
      .filter({ visible: true })
      .first()
      .click();
    const bulkBar = page.getByRole('menu', { name: /actions supplémentaires/i });

    await page
      .getByRole('button', { name: /plus d'actions/i })
      .filter({ visible: true })
      .first()
      .click();
    await page.getByRole('menuitem', { name: /modifier la deadline/i }).click();
    await expectCosmoCalendar(page, bulkBar);
  });

  test('surface 5 — l’échéance d’une tâche d’ÉQUIPE', async ({ demoPage: page }) => {
    await navTo(page, /entreprise/i, /\/entreprise/);
    await openOrgSection(page, /^tâches/i);
    await page.waitForURL(/\/entreprise\/tasks/);
    const dialog = await openFirstTeamTask(page);
    await dialog.getByRole('button', { name: /échéance|sélectionner une date/i }).first().click();
    await expectCosmoCalendar(page, dialog);
  });

  test('surface 6 — l’échéance de la popup de dépendances d’ÉQUIPE', async ({ demoPage: page }) => {
    await navTo(page, /entreprise/i, /\/entreprise/);
    await openOrgSection(page, /^tâches/i);
    await page.waitForURL(/\/entreprise\/tasks/);
    const taskDialog = await openFirstTeamTask(page);
    // Les dépendances sont un ONGLET de la fiche depuis l'audit des popups du
    // 2026-09-25 (f3a49583), plus un bouton de section repliable.
    await taskDialog.getByRole('tab', { name: /^dépendances/i }).click();
    // Deux colonnes depuis 66ba1f31 : le déclencheur est « Ajouter un prérequis ».
    await taskDialog.getByRole('button', { name: /ajouter un prérequis/i }).click();

    const picker = page.getByRole('dialog', { name: /ajouter une dépendance/i });
    await expect(picker).toBeVisible({ timeout: 10_000 });
    await picker.getByRole('button', { name: /^créer une tâche$/i }).click();
    await picker.getByRole('button', { name: /échéance|sélectionner une date/i }).first().click();
    await expectCosmoCalendar(page, picker);
  });

  test('les flèches déplacent le focus dans la grille (React 18 / forwardRef)', async ({
    demoPage: page,
  }) => {
    // Passe par la surface 2 (popup de dépendances) : son sélecteur est le
    // DatePicker COSMO, raccourcis compris. La popup « Planifier » qui servait
    // ici est supprimée (2026-10-29).
    await navTo(page, /to ?do|tâches|tasks/i, /\/tasks/);
    await openFirstOwnRowMenu(page);
    await page.getByRole('menuitem', { name: /^modifier$/i }).click();
    const taskDialog = page.getByRole('dialog', { name: /modifier la tâche/i });
    await expect(taskDialog).toBeVisible({ timeout: 10_000 });
    await taskDialog.getByRole('tab', { name: /^dépendances/i }).click();
    await taskDialog.getByRole('button', { name: /ajouter une tâche bloquante/i }).click();
    const picker = page.getByRole('dialog', { name: /ajouter une dépendance/i });
    await expect(picker).toBeVisible({ timeout: 10_000 });
    await picker.getByRole('button', { name: /^créer une tâche$/i }).click();
    await picker.getByRole('button', { name: /échéance|sélectionner une date/i }).first().click();
    await expect(page.getByRole('group', { name: PRESETS })).toBeVisible({ timeout: 10_000 });

    // `autoFocus` (et non `initialFocus`, mort depuis react-day-picker 9) doit
    // avoir posé le focus DANS la grille, pas sur la rangée de raccourcis.
    const before = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    await page.keyboard.press('ArrowRight');
    const after = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));

    // 🔴 Le vrai défaut : `ref.current?.focus()` de `CalendarDayButton` ne
    // faisait RIEN, parce que `Button` n'était pas un `forwardRef` et que ce
    // projet est sur React 18. Le focus ne bougeait donc jamais.
    expect(before).toBeTruthy();
    expect(after).not.toBe(before);
  });
});

/**
 * ═══════════════════════════════════════════════════════════════════
 * TÉMOIN de C-72 — la borne se lit dans le fuseau du NAVIGATEUR
 * ═══════════════════════════════════════════════════════════════════
 *
 * Sans ce témoin, la correction ci-dessus n'est qu'un déplacement de code : le
 * cas nominal tourne sous le fuseau de `playwright.config.ts`, donc il reste
 * vert que la date vienne de Node ou de la page, tant que les deux horloges
 * concordent. Sur la machine d'un développeur français, elles concordent
 * toujours ; sur le runner CI, seulement 22 heures sur 24. **C'est exactement
 * pour ça que le défaut a vécu jusqu'ici.**
 *
 * 🔴 Pourquoi DEUX fuseaux et pas un. Aucun fuseau fixe ne garantit de tomber
 * sur un autre jour que le processus de test : ça dépend de l'heure. Ces
 * deux-là sont à **26 heures l'un de l'autre**, l'écart maximal du monde, donc
 * ils ne sont JAMAIS le même jour. Quelle que soit l'horloge du runner, elle
 * diverge d'au moins l'un des deux — le témoin ne peut pas être vert par
 * chance.
 *
 * Vus rouges avant la correction (en réintroduisant le `new Date()` côté Node),
 * verts après.
 */
for (const timezoneId of ['Pacific/Kiritimati', 'Etc/GMT+12']) {
  test.describe(`C-72 — la borne du report en masse, navigateur en ${timezoneId}`, () => {
    test.describe.configure({ timeout: 120_000 });
    test.use({ timezoneId });

    test('hier reste refusé, aujourd’hui reste ouvert', async ({ demoPage: page }) => {
      await assertBulkSnoozeFloor(page);
    });
  });
}
