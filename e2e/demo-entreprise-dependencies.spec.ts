import type { Page } from '@playwright/test';
import { test, expect, navTo, openOrgSection } from './fixtures';

/**
 * Dépendances entre tâches + chemin critique (mig. 108) et responsable
 * d'équipe (mig. 107), en mode démo sur l'org seedée « Nova Studio ».
 *
 * Ces tests visent ce que les tests unitaires ne peuvent pas voir : que le
 * graphe seedé arrive bien jusqu'au rendu, dans les deux sens de lecture, et
 * que le chemin critique se RECALCULE après une écriture. La régression qui a
 * motivé ce fichier — une tâche isolée masquant une vraie chaîne — était
 * invisible en test unitaire parce que toutes les tâches y étaient connectées.
 *
 * ⚠️ Même précaution que `demo-entreprise.spec.ts` : on ancre les onglets au
 * DÉBUT du libellé, jamais à la fin — le badge de nouveautés entre dans le nom
 * accessible du bouton (« Projets 3 nouveautés »).
 */

/** Passe la vue Projets sur l'un des trois modes de la barre d'outils. */
const switchView = async (page: Page, name: 'Liste' | 'Tableau' | 'Planning') => {
  // Sur téléphone, la barre « Vue » vit dans la feuille « Filtres » depuis la
  // refonte mobile (maquettes 242 et 250, 29ceaa6c) : on l'ouvre d'abord, et
  // on la referme après le choix.
  // 🔴 Décidé par la LARGEUR (seuil `useIsMobile`, 768 px), pas par la
  // visibilité de la barre : lue avant son rendu, celle-ci faisait croire à
  // un téléphone sur desktop, et le test cherchait un « Filtres » inexistant
  // (six échecs chromium, 2026-10-11).
  const dansFeuille = (page.viewportSize()?.width ?? 1280) < 768;
  if (dansFeuille) await page.getByRole('button', { name: /^filtres$/i }).click();
  await page.getByRole('group', { name: /vue/i }).filter({ visible: true }).first().getByRole('button', { name }).click();
  if (dansFeuille) {
    const feuille = page.getByRole('dialog', { name: /^filtres$/i });
    if (await feuille.isVisible().catch(() => false)) await page.keyboard.press('Escape');
    await expect(feuille).toBeHidden({ timeout: 5_000 });
  }
  // Sur téléphone, les cartes de la Liste arrivent repliées.
  if (dansFeuille && name === 'Liste') {
    // Reconnues à leur chevron : le responsable et la date de fin d'un projet, ou
    // l'avatar d'une tâche, portent aussi `aria-expanded` depuis le 2026-12-23,
    // mais ils ouvrent un choix, pas une carte.
    const repliees = page.locator('[data-guide-id="projects-list"] button[aria-expanded="false"]:has(> svg.lucide-chevron-right)');
    await expect(repliees.first()).toBeVisible({ timeout: 10_000 });
    while (await repliees.count()) await repliees.first().click();
  }
};

/**
 * DEUX dialogues coexistent dès que le sélecteur de dépendances est ouvert :
 * la modale de tâche et le sélecteur. Un `getByRole('dialog')` nu devient donc
 * ambigu (violation du mode strict), d'où ces deux accesseurs nommés.
 *
 * ⚠️ Ces tests cherchaient `getByRole('menuitem')`, hérité d'une époque où le
 * sélecteur était un menu déroulant. Il est devenu un dialogue avec une LISTE
 * À COCHER (`<ul><li><button aria-pressed>`), qui ne porte aucun `menuitem` :
 * la requête ne pouvait donc plus rien trouver, et les deux tests échouaient
 * en CI depuis le 2026-08-30 sans que le produit ait quoi que ce soit. Le
 * parcours réel est désormais : cocher, PUIS confirmer.
 */
const taskDialog = (page: Page) => page.getByRole('dialog', { name: /modifier la tâche/i });
const pickerDialog = (page: Page) =>
  page.getByRole('dialog', { name: /ajouter une dépendance/i });

/** Les dépendances vivent dans « Plus de détails », replié à l'ouverture de la fiche. */
const openDependencies = (dialog: ReturnType<Page['getByRole']>) =>
  dialog.getByRole('button', { name: /^plus de détails/i }).click();

const side = (dialog: ReturnType<Page['getByRole']>, name: RegExp) => dialog.getByRole('region', { name });

/**
 * Le chemin critique n'a plus de légende depuis la vue Planning allégée
 * (6062fcdb, 2026-10-30) : il ne se lit plus qu'au surlignage ambre des barres.
 * Sa présence prouve que le graphe seedé a traversé repository → hook →
 * calcul → rendu. La durée chiffrée n'est plus affichée nulle part.
 */
const criticalBars = (page: Page) => page.locator('button.ring-amber-500');

/**
 * Deux lignes, « Bloquée par » et « Bloque », chacune avec son « Ajouter ».
 * Le sélecteur, lui, s'appelle toujours « Ajouter une dépendance ».
 */
const addBlocker = (dialog: ReturnType<Page['getByRole']>) =>
  side(dialog, /^bloquée par$/i).getByRole('button', { name: /^ajouter$/i });

test.describe('Entreprise — dépendances et chemin critique (démo)', () => {
  test.describe.configure({ timeout: 120_000 });

  test('Planning : le chemin critique est signalé', async ({ demoPage: page }) => {
    await navTo(page, /entreprise/i, /\/entreprise/);
    await expect(page.getByRole('heading', { name: /nova studio/i })).toBeVisible({ timeout: 15_000 });

    await openOrgSection(page, /^projets/i);
    await page.waitForURL(/\/entreprise\/projects/);
    await switchView(page, 'Planning');

    await expect(criticalBars(page).first()).toBeVisible({ timeout: 15_000 });

    await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  });

  test('Planning : le chemin retenu est la branche la plus LONGUE, pas la plus fournie', async ({ demoPage: page }) => {
    await navTo(page, /entreprise/i, /\/entreprise/);
    await openOrgSection(page, /^projets/i);
    await page.waitForURL(/\/entreprise\/projects/);
    await switchView(page, 'Planning');
    await expect(criticalBars(page).first()).toBeVisible({ timeout: 15_000 });

    const ringed = await page.evaluate(() =>
      [...document.querySelectorAll('button.ring-amber-500')]
        .map((b) => (b.getAttribute('aria-label') ?? '').split(',')[0]));

    // Seed « Refonte du site » : Maquettes → Intégration → { Optimisation →
    // Analytics | Audit WCAG }. La branche Optimisation/Analytics est plus
    // lourde, l'Audit ne doit donc PAS être surligné.
    expect(ringed).toContain('Setup analytics');
    expect(ringed).not.toContain('Audit accessibilité WCAG');

    // Régression : le projet « Lancement produit » contient une tâche isolée
    // aussi longue que sa chaîne. Elle masquait tout le chemin de ce projet.
    expect(ringed).toContain('Kit presse');
  });

  test('Modale : les deux sens de dépendance, et l’alerte de blocage', async ({ demoPage: page }) => {
    await navTo(page, /entreprise/i, /\/entreprise/);
    await openOrgSection(page, /^projets/i);
    await page.waitForURL(/\/entreprise\/projects/);
    await switchView(page, 'Liste');

    // « Kit presse » est bloquée par « Plan de communication » dans le seed.
    await page.getByRole('button', { name: /Modifier la tâche Kit presse/i }).click();
    const dialog = taskDialog(page);
    await expect(dialog).toBeVisible({ timeout: 10_000 });

    // L'alerte doit être lisible SANS déplier : c'est elle qui change la
    // décision de démarrer la tâche (`TeamTaskBlockedNote`).
    await expect(dialog.getByRole('button', { name: /^plus de détails/i })).toHaveAttribute('aria-expanded', 'false');
    await expect(dialog.getByText(/en attente de \d+ tâche/i)).toBeVisible();

    await openDependencies(dialog);
    await expect(side(dialog, /^bloquée par$/i).getByText('Plan de communication')).toBeVisible();
  });

  test('Modale : une tâche sans blocage annonce qu’elle peut démarrer', async ({ demoPage: page }) => {
    await navTo(page, /entreprise/i, /\/entreprise/);
    await openOrgSection(page, /^projets/i);
    await page.waitForURL(/\/entreprise\/projects/);
    await switchView(page, 'Liste');

    // « Plan de communication » ne dépend de rien mais bloque « Kit presse » :
    // le sens « Bloque » est celui qu'on oublie, il doit être visible.
    await page.getByRole('button', { name: /Modifier la tâche Plan de communication/i }).click();
    const dialog = taskDialog(page);
    await expect(dialog).toBeVisible({ timeout: 10_000 });

    await openDependencies(dialog);
    await expect(side(dialog, /^bloquée par$/i).getByRole('listitem')).toHaveCount(0);
    await expect(dialog.getByRole('region', { name: /^bloque$/i }).getByText('Kit presse')).toBeVisible();
  });

  test('Ajout : le sélecteur propose aussi les autres projets, et désactive un lien déjà posé', async ({ demoPage: page }) => {
    await navTo(page, /entreprise/i, /\/entreprise/);
    await openOrgSection(page, /^projets/i);
    await page.waitForURL(/\/entreprise\/projects/);
    await switchView(page, 'Liste');

    await page.getByRole('button', { name: /Modifier la tâche Plan de communication/i }).click();
    const dialog = taskDialog(page);
    await openDependencies(dialog);
    await addBlocker(dialog).click();

    const picker = pickerDialog(page);
    await expect(picker).toBeVisible();

    // Une dépendance peut relier deux projets de la même entreprise (mig. 286).
    const items = (await picker.getByRole('listitem').allInnerTexts()).join('\n');
    expect(items).toContain('Setup analytics');

    // « Kit presse » est déjà reliée dans l'autre sens : la choisir créerait un
    // cycle que la base refuserait. Elle reste AFFICHÉE, avec sa raison, mais
    // n'est pas sélectionnable — montrer pourquoi une option est indisponible
    // vaut mieux que la faire disparaître sans rien dire. C'est la propriété
    // qui compte ; l'ancienne version de ce test exigeait sa disparition pure
    // et simple, ce que le produit ne fait plus.
    const dejaLiee = picker.getByRole('listitem').filter({ hasText: 'Kit presse' });
    await expect(dejaLiee).toBeVisible();
    await expect(dejaLiee.getByRole('button')).toBeDisabled();

    // Et il reste bien des candidats réellement sélectionnables.
    const selectionnables = picker.getByRole('listitem').getByRole('button', { disabled: false });
    expect(await selectionnables.count()).toBeGreaterThan(0);
  });

  test('Écriture : ajouter une dépendance rallonge le chemin critique', async ({ demoPage: page }) => {
    await navTo(page, /entreprise/i, /\/entreprise/);
    await openOrgSection(page, /^projets/i);
    await page.waitForURL(/\/entreprise\/projects/);

    const readCritical = async () => {
      await switchView(page, 'Planning');
      await expect(criticalBars(page).first()).toBeVisible({ timeout: 15_000 });
      return page.evaluate(() =>
        document.querySelectorAll('button.ring-amber-500').length);
    };

    const before = await readCritical();

    await switchView(page, 'Liste');
    await page.getByRole('button', { name: /Modifier la tâche Plan de communication/i }).click();
    const dialog = taskDialog(page);
    await openDependencies(dialog);
    await addBlocker(dialog).click();

    // Le picker est une liste à cocher, pas un menu : on sélectionne, PUIS on
    // confirme. Le bouton de confirmation porte le nombre choisi, ce qui le
    // distingue du déclencheur resté dans la modale de tâche.
    const picker = pickerDialog(page);
    // Même projet : le chemin critique se calcule projet par projet.
    await picker.getByRole('listitem').filter({ hasText: 'Préparer la démo investisseurs' }).getByRole('button').click();
    await picker.getByRole('button', { name: /^ajouter 1 dépendance$/i }).click();
    await expect(picker).toBeHidden();

    await expect(side(dialog, /^bloquée par$/i)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Un maillon de plus dans la chaîne : le surlignage doit suivre. C'est ce
    // qui prouve que le calcul est bien dérivé de la donnée, pas figé au 1er
    // rendu.
    const after = await readCritical();
    expect(after).toBeGreaterThan(before);
  });
});

/**
 * Les responsables vivent sur la PAGE D'ÉQUIPE (« Responsables et membres »)
 * depuis l'audit Membres du 2026-09-24 (9bc73f5e) : la section Membres n'est
 * plus que l'annuaire. Ces cas lisaient l'annuaire et n'y trouvaient plus
 * aucun badge.
 *
 * `exact` : sans lui, « Responsables et membres » (le titre) compte aussi.
 */
const leadBadges = (page: Page) => page.getByText('Responsable', { exact: true });

async function openTeam(page: Page, name: 'Design' | 'Dev') {
  await openOrgSection(page, /^équipes/i);
  await page.waitForURL(/\/entreprise\/teams$/);
  await page.getByRole('link', { name: new RegExp(`^${name}$`, 'i') }).click();
  await expect(page.getByRole('heading', { name: /responsables et membres/i })).toBeVisible({ timeout: 15_000 });
}

test.describe('Entreprise — responsable d’équipe (démo)', () => {
  test.describe.configure({ timeout: 120_000 });

  test('Le responsable est visible par tous, pas seulement par ceux qui peuvent le changer', async ({ demoPage: page }) => {
    await navTo(page, /entreprise/i, /\/entreprise/);

    // Le seed nomme Marie (Design) et Jean (Dev) responsables : un badge par
    // équipe, chacun sur sa page.
    await openTeam(page, 'Design');
    await expect(leadBadges(page).first()).toBeVisible({ timeout: 15_000 });
    await openTeam(page, 'Dev');
    await expect(leadBadges(page).first()).toBeVisible({ timeout: 15_000 });
  });

  test('Nommer un responsable : plusieurs par équipe, et scopé à cette équipe', async ({ demoPage: page }) => {
    await navTo(page, /entreprise/i, /\/entreprise/);
    await openTeam(page, 'Design');
    await expect(leadBadges(page).first()).toBeVisible({ timeout: 15_000 });

    // On compte les responsables par LEUR commande (« Retirer le rôle de
    // responsable », une par responsable), pas par le texte « Responsable ».
    const leads = page.getByRole('button', { name: /^retirer le rôle de responsable/i });
    const before = await leads.count();
    expect(before).toBeGreaterThan(0);

    // Les responsables des AUTRES équipes, photographiés avant la promotion.
    // Comparer à une photo plutôt qu'à une borne : « au plus 2 équipes avec
    // un responsable » était juste avec deux équipes de démo, et faux dès la
    // troisième (Marketing, 1284a5f5), sans que rien n'ait régressé.
    const leadsOutsideDesign = () =>
      page.evaluate(() => {
        const raw = localStorage.getItem('cosmo_org_team_members');
        const rows = raw ? (JSON.parse(raw) as { teamId: string; userId: string; isLead: boolean }[]) : [];
        return rows
          .filter((m) => m.isLead && m.teamId !== 'team-design')
          .map((m) => `${m.teamId}:${m.userId}`)
          .sort();
      });
    const othersBefore = await leadsOutsideDesign();
    expect(othersBefore.length).toBeGreaterThan(0);

    await page.getByRole('button', { name: /nommer responsable de l'équipe/i }).first().click();

    // Le rôle est multiple : nommer un second responsable ne révoque pas le
    // premier — c'est la différence avec `created_by`, qui était unique.
    await expect(leads).toHaveCount(before + 1, { timeout: 10_000 });

    // Et il reste porté par l'appartenance à UNE équipe : la promotion n'a
    // rien changé aux responsables des autres équipes.
    expect(await leadsOutsideDesign()).toEqual(othersBefore);
  });
});

test.describe('Entreprise · pastille d\'Aperçu (démo)', () => {
  test.describe.configure({ timeout: 120_000 });

  test('elle compte ce qui attend une décision, et la cloche ne la fait pas baisser', async ({ demoPage: page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await navTo(page, /entreprise/i, /\/entreprise/);
    await expect(page.getByRole('heading', { name: /nova studio/i })).toBeVisible({ timeout: 15_000 });

    // Une seule pastille dans toute la navigation, sur Aperçu.
    const nav = page.getByRole('navigation', { name: /sections de l.entreprise/i });
    const pastille = nav.locator('[data-org-decisions]');
    await expect(pastille).toHaveCount(1, { timeout: 15_000 });
    await expect(nav.getByRole('link', { name: /^aperçu.*décision/i })).toBeVisible();
    const avant = await pastille.innerText();

    const cloche = page.getByRole('button', { name: /notification/i }).filter({ visible: true }).first();
    // Au clavier : le toast des retards couvre la cloche, et la souris posée dessus suspend sa fermeture.
    await cloche.press('Enter');
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(pastille).toHaveText(avant, { timeout: 15_000 });
  });
});
