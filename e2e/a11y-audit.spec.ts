// ═══════════════════════════════════════════════════════════════════
// Audit a11y WCAG AA — 2026-05-29
//
// Lance axe-core sur les routes publiques + protégées (mode démo) et
// dump les violations dans le rapport HTML Playwright.
//
// Guard CI : `critical` est bloquant depuis l'audit architecture TOP-8, et
// `serious` l'est devenu le 2026-09-04 (C-23), sauf pour les règles nommées
// dans `SERIOUS_NOT_BLOCKING` — aujourd'hui une seule, le contraste, dont
// l'arbitrage a ete RENDU le 2026-09-13 (C-23 : on garde #2563eb) et dont la
// dispense est donc definitive, motivee dans `docs/ACCESSIBILITY.md`.
//
// ⚠️ CE QUE CE FICHIER NE MESURE PAS, et il faut le savoir avant de lire ses
// chiffres : axe ne scanne que l'ÉTAT INITIAL de chaque route. Aucune modale,
// aucun menu, aucun calendrier ouvert n'entre dans ces totaux. Seule
// exception : `/agenda`, scanné en plus dans chaque vue du sélecteur
// (2026-10-22).
// ═══════════════════════════════════════════════════════════════════

import { test, expect, navTo } from './fixtures';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { Result } from 'axe-core';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

/**
 * Les règles `serious` qui restent NON bloquantes, et pourquoi.
 *
 * 🔴 CETTE LISTE EST NOMINATIVE EXPRÈS. Un seuil global (« bloquer critical,
 * dumper serious ») ne dit pas ce qu'on laisse passer : il laisse passer TOUT
 * ce qui n'a pas encore été regardé. Mesuré le 2026-09-04 : la landing portait
 * un `aria-prohibited-attr` — un `aria-label` sur un `div` sans rôle, dont les
 * enfants étaient `aria-hidden`, donc un bloc entièrement MUET pour un lecteur
 * d'écran — depuis assez longtemps pour qu'aucun run ne s'en émeuve. C'était
 * `serious`, donc dumpé, donc invisible.
 *
 * Depuis, tout `serious` casse la CI SAUF ce qui est nommé ici.
 */
const SERIOUS_NOT_BLOCKING: Record<string, string> = {
  // C-23, TRANCHÉ le 2026-09-13 : cette dispense est DÉFINITIVE, elle n'attend
  // plus rien. Elle attendait C-25, puis « un second arbitrage de marque » ;
  // les deux sont rendus, et la décision est de GARDER `#2563eb`.
  //
  // Ce qu'elle couvre exactement, et rien d'autre :
  //
  //  · le noyau reproductible — `#2563eb` sur son propre fond teinté à 10 %
  //    (`#e3ebfa`), à 4,31:1 pour 4,5 requis. Ce sont 9 nœuds, mais UN SEUL
  //    composant : le lien « Créez un compte » de `DemoConversionBanner`, rendu
  //    sur les 9 routes protégées ;
  //  · tout le reste, qu'axe mesure EN PLEIN FONDU d'entrée de route. Ces
  //    paires-là ne sont PAS reproductibles — trois passes du même commit ont
  //    rendu 21, 41 puis 55 nœuds, une quatrième 18 — et leurs ratios s'étalent
  //    de 1,02 à 4,44 selon l'instant où axe photographie l'opacité. Le même
  //    élément y apparaît sous des couleurs différentes d'une passe à l'autre
  //    (`#2563eb` devient `#2573eb`, `#487cee`, `#729af1`…), ce qui a longtemps
  //    fait croire à une famille « dégradé du bouton principal » distincte :
  //    c'est le même bleu, photographié plus tôt. Durcir dessus rendrait la CI
  //    instable sans rendre quoi que ce soit plus lisible.
  //
  // 🔴 La justification complète, son périmètre d'acceptabilité et ce qu'elle
  // NE couvre pas sont écrits dans `docs/ACCESSIBILITY.md`, section
  // « C-23 — pourquoi le bleu du thème clair reste à 4,31:1 (décidé le
  // 2026-09-13) ». Une dispense sans décision écrite est une régression qu'on a
  // décidé de ne plus voir : celle-ci renvoie à sa décision, nommément.
  //
  // ⚠️ La dispense n'est pas un blanc-seing : le ratio de la paire gardée est
  // verrouillé par un CLIQUET, `src/theme-contrast.guard.test.ts` § « C-23 »,
  // qui refuse qu'elle descende sous 4,31:1. Sans lui, la seule garde qui voit
  // cette paire étant celle-ci, une dérive passerait en silence.
  //
  // ❌ Ne JAMAIS étendre cette entrée à autre chose que du contraste, et ne
  // jamais s'en réclamer pour un libellé de bouton, un message d'erreur ou une
  // couleur sémantique — `--color-error` est passé à `red-600` précisément
  // parce que ce raisonnement-là ne s'y transporte pas.
  'color-contrast':
    'C-23 tranche le 2026-09-13 : on garde #2563eb. Motif et perimetre dans '
    + 'docs/ACCESSIBILITY.md, section "C-23 — pourquoi le bleu du theme clair '
    + 'reste a 4,31:1". Cliquet : src/theme-contrast.guard.test.ts.',
};

/**
 * Échoue le test sur toute violation `critical`, et sur toute violation
 * `serious` dont la règle n'est pas nommément dispensée ci-dessus.
 */
function assertNoCritical(violations: Result[], route: string) {
  const criticals = violations.filter(v => v.impact === 'critical');
  expect(
    criticals,
    `[a11y] ${route} — violation(s) critical: ${criticals.map(v => v.id).join(', ')}`,
  ).toHaveLength(0);

  const serious = violations.filter(
    v => v.impact === 'serious' && !(v.id in SERIOUS_NOT_BLOCKING),
  );
  expect(
    serious,
    [
      `[a11y] ${route} — violation(s) serious non dispensée(s) : ` +
        serious.map(v => `${v.id} (${v.nodes.length} noeud(s))`).join(', '),
      'Corriger, ou ajouter la règle à SERIOUS_NOT_BLOCKING AVEC sa raison et',
      "l'item qui la porte. Une dispense sans item est une regression qu'on",
      'a decide de ne plus voir.',
    ].join(String.fromCharCode(10)),
  ).toHaveLength(0);
}

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];
const OUT_DIR = 'test-results/a11y';

async function scan(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(TAGS)
    .analyze();
  try { mkdirSync(OUT_DIR, { recursive: true }); } catch { /* ignore */ }
  // Compact summary for the audit report.
  const summary = results.violations.map(v => ({
    id: v.id,
    impact: v.impact,
    tags: v.tags,
    help: v.help,
    nodes: v.nodes.length,
    // 🔴 TOUS les noeuds, plus les trois premiers. Le `slice(0, 3)` d'origine
    // est ce qui a produit un enonce FAUX dans le backlog : « trois violations
    // distinctes, deux tokens, bon marche », alors que la mesure complete rend
    // onze paires de couleurs sur 74 noeuds. Un echantillon rapporte comme un
    // total est pire qu'une absence de mesure — on agit dessus.
    samples: v.nodes.map(n => ({
      target: n.target,
      failureSummary: n.failureSummary,
      html: n.html.slice(0, 200),
    })),
  }));
  writeFileSync(join(OUT_DIR, `${label}.json`), JSON.stringify(summary, null, 2));
  return results.violations;
}

test.describe('a11y audit', () => {
  // The first navigation triggers vite's on-demand compile of heavy pages
  // (LandingPage + showcases). Give the cold-start headroom so the suite
  // doesn't flake on the very first goto under CI/loaded machines.
  // ⚠️ Plus de `describe.configure({ timeout: 120_000 })` ici : il écrasait
  // les 180 s du project mobile-safari (playwright.config.ts), et « Settings »
  // mourait à 120 s sous WebKit (2026-10-10). Sur les autres projects, 120 s
  // est déjà le délai global : rien ne change pour eux.

  test('Landing (public)', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    // 🔴 Le bas de la landing ne monte qu'au premier geste (`BelowFold.tsx`,
    // TBT mobile) : sans ce défilement, l'audit ne verrait que le hero.
    await page.evaluate(() => window.scrollBy(0, 1));
    await page.locator('#faq').first().waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {});
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForLoadState('networkidle');
    const violations = await scan(page, 'landing');
    console.log(`[a11y] Landing: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'Landing');
  });

  test('Login (public)', async ({ page }) => {
    await page.goto('/login');
    await page.waitForLoadState('networkidle');
    const violations = await scan(page, 'login');
    console.log(`[a11y] Login: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'Login');
  });

  test('Dashboard (demo)', async ({ demoPage }) => {
    const violations = await scan(demoPage, 'dashboard');
    console.log(`[a11y] Dashboard: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'Dashboard');
  });

  // Navigation SPA par défaut : elle vérifie au passage que le lien de nav
  // existe et pointe au bon endroit.
  //
  // NB : le commentaire historique « goto() casse le mode démo » est PÉRIMÉ.
  // Le mode démo est persisté dans localStorage (`cosmo_demo_active`, cf.
  // src/lib/app-mode.store.ts → wasDemoPersisted) et AuthContext restaure le
  // compte démo au rechargement. `goto()` est donc sûr après login — on s'en
  // sert pour les routes sans lien de nav (cf. Premium plus bas).
  test('Tasks (demo)', async ({ demoPage }) => {
    await navTo(demoPage, /to ?do|tâches|tasks/i, /\/tasks/);
    await demoPage.waitForLoadState('networkidle');
    const violations = await scan(demoPage, 'tasks');
    console.log(`[a11y] Tasks: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'Tasks');
  });

  test('Habits (demo)', async ({ demoPage }) => {
    await navTo(demoPage, /habitudes|habits/i, /\/habits/);
    await demoPage.waitForLoadState('networkidle');
    const violations = await scan(demoPage, 'habits');
    console.log(`[a11y] Habits: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'Habits');
  });

  test('OKR (demo)', async ({ demoPage }) => {
    // Viewport-aware : sur mobile, OKR est dans le sheet « Plus » de la tab bar
    await navTo(demoPage, /okr/i, /\/okr/);
    await demoPage.waitForLoadState('networkidle');
    const violations = await scan(demoPage, 'okr');
    console.log(`[a11y] OKR: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'OKR');
  });

  test('Agenda (demo)', async ({ demoPage }) => {
    await navTo(demoPage, /agenda/i, /\/agenda/);
    await demoPage.waitForLoadState('networkidle');
    // FullCalendar est heavy — laisser le temps au rendu initial
    await demoPage.waitForTimeout(1_000);
    const violations = await scan(demoPage, 'agenda');
    console.log(`[a11y] Agenda: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'Agenda');

    // 🔴 2026-10-22 · CHAQUE vue, pas seulement la vue d'arrivée. FullCalendar
    // RECRÉE ses défileurs à chaque changement de vue, et `useFocusableScrollers`
    // réécrit les rôles de la grille sur ceux qui débordent (C-119, puis la
    // réparation `aria-required-children` / `aria-required-parent` du
    // 2026-10-02). Le mois n'a pas la même structure que les grilles horaires :
    // n'auditer que l'état initial laissait deux vues sur trois sans verdict.
    // Bureau : Jour / Semaine / Mois. Mobile : Jour / 2J / Mois.
    const switcher = demoPage
      .locator('[data-tutorial-id="agenda-view-switcher"], [data-tutorial-id="agenda-mobile-view-switcher"]')
      .filter({ visible: true })
      .first();
    // `locator('button')` : boutons au bureau, boutons radio sur téléphone.
    const boutons = switcher.locator('button');
    // `networkidle` peut tomber avant que la page lazy soit peinte, et `count()`
    // n'attend rien : il rendrait 0.
    await expect(boutons.first()).toBeVisible();
    const nbVues = await boutons.count();
    expect(nbVues, 'le sélecteur de vue de /agenda doit être visible').toBeGreaterThanOrEqual(3);
    for (let i = 0; i < nbVues; i++) {
      const bouton = boutons.nth(i);
      const nom = ((await bouton.textContent()) ?? '').trim();
      await bouton.click();
      // Le rôle des défileurs se pose à la frame qui suit leur dimensionnement.
      await demoPage.waitForTimeout(800);
      const vue = await demoPage.evaluate(() => {
        // Le calendrier de bureau et celui du mobile coexistent dans le DOM.
        // `cosmo-fc-view-<type>` : posé par `viewClass` (src/lib/fullcalendar-theme.ts).
        const el = [...document.querySelectorAll<HTMLElement>('.cosmo-fc-view')]
          .find(v => v.getClientRects().length > 0);
        return [...(el?.classList ?? [])].find(c => c.startsWith('cosmo-fc-view-')) ?? '?';
      });
      const label = `agenda-${vue.replace(/^cosmo-fc-view-/, '')}`;
      const parVue = await scan(demoPage, label);
      console.log(`[a11y] Agenda, vue « ${nom} » (${vue}) : ${parVue.length} violation(s)`);
      assertNoCritical(parVue, `Agenda, vue ${nom}`);
    }
  });

  test('Entreprise (demo)', async ({ demoPage }) => {
    // Membre de « Nova Studio » en démo — lien visible (sidebar ou sheet Plus).
    await navTo(demoPage, /entreprise/i, /\/entreprise/);
    await demoPage.waitForLoadState('networkidle');
    // Mesurée avant l'arrivée de sa barre, la page passait au hasard (2026-12-26).
    if ((demoPage.viewportSize()?.width ?? 1280) >= 768) {
      await demoPage.getByRole('button', { name: /changer d'entreprise/i }).waitFor({ timeout: 30_000 });
    }
    const violations = await scan(demoPage, 'entreprise');
    console.log(`[a11y] Entreprise: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'Entreprise');
  });

  test('Statistics (demo)', async ({ demoPage }) => {
    // Plus de lien dans la barre : Statistiques vit dans le menu du compte.
    await demoPage.goto('/statistics');
    await expect(demoPage).toHaveURL(/\/statistics/);
    await demoPage.waitForLoadState('networkidle');
    const violations = await scan(demoPage, 'statistics');
    console.log(`[a11y] Statistics: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'Statistics');
  });

  test('Settings (demo)', async ({ demoPage }) => {
    // `goto` direct (sûr en démo, cf. la note plus haut) : ce test audite la
    // PAGE, pas le chemin. La feuille « Plus » qu'empruntait `navTo` était le
    // point fragile sous WebKit (instable le 2026-10-10), et elle reste
    // couverte par les parcours qui la testent pour elle-même.
    await demoPage.goto('/settings');
    await expect(demoPage).toHaveURL(/\/settings/);
    await demoPage.waitForLoadState('networkidle');
    // Un audit sur une page pas encore peinte rendrait 0 violation : la page
    // doit être LÀ avant de scanner.
    await expect(demoPage.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 20_000 });
    const violations = await scan(demoPage, 'settings');
    console.log(`[a11y] Settings: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'Settings');
  });

  test('Premium (demo)', async ({ demoPage }) => {
    // Pas de navTo ici : le lien « Premium » de la sidebar desktop est rendu
    // sous condition `PREMIUM_ENFORCED` (= false depuis 2026-06-21, premium
    // gratuit pour tous — cf. src/modules/billing/premium-config.ts). Sans lien
    // visible, navTo basculait sur la branche mobile et cherchait un bouton
    // « Plus d'options » inexistant sur desktop → timeout de 120 s.
    // La route et la page existent toujours : on y va par URL (le mode démo
    // survit au rechargement, cf. commentaire plus haut) afin que le scan a11y
    // de la page Premium reste actif quel que soit l'état du kill-switch.
    await demoPage.goto('/premium');
    await demoPage.waitForLoadState('networkidle');
    await expect(demoPage.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 });
    const violations = await scan(demoPage, 'premium');
    console.log(`[a11y] Premium: ${violations.length} violation(s)`);
    assertNoCritical(violations, 'Premium');
  });
});
