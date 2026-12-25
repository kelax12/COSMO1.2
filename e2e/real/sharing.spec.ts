import {
  test, expect, loginViaUi, seedTask, adminClient, tasksList, newSession, goto, reload, expectNoErrorToast,
} from './helpers';

/**
 * Parcours 6 · partager une tâche entre deux comptes.
 *
 * La RLS de `shared_tasks` (mig. 036) et `get_my_tasks()` (mig. 103 : une
 * tâche partagée n'apparaît chez le destinataire qu'APRÈS son acceptation) ne
 * se prouvent qu'avec deux vrais comptes. L'amitié est posée en préalable
 * (`friend_requests` puis la RPC réelle `accept_friend_request_v2`) : le geste
 * testé est le PARTAGE, par l'interface.
 */
test('partager une tâche entre deux comptes', async ({ page, browser, baseURL, makeAccount }, testInfo) => {
  const alice = await makeAccount('alice');
  const bob = await makeAccount('bob');

  // ── Préalable : Alice et Bob sont amis ──
  // Insertion par service_role, forme de `sendFriendRequest` (sans `user_id`, mig. 250).
  const { data: request, error: reqError } = await adminClient
    .from('friend_requests')
    .insert([{ email: bob.email, status: 'pending', sent_at: new Date().toISOString(), sender_id: alice.id }])
    .select()
    .single();
  expect(reqError, reqError?.message).toBeNull();
  const { error: acceptError } = await bob.client.rpc('accept_friend_request_v2', { request_id: request!.id });
  expect(acceptError, acceptError?.message).toBeNull();

  // ── Alice crée une tâche et la partage avec Bob, par l'interface ─────────
  await loginViaUi(page, alice);
  const taskName = `Tâche partagée ${Date.now()}`;
  await seedTask(alice, taskName);
  await goto(page, '/tasks');
  await tasksList(page).getByRole('row', { name: taskName, exact: true }).first().press('Enter'); // un clic sur le nom le renomme en ligne
  const modal = page.getByRole('dialog', { name: /modifier la tâche/i });
  await expect(modal).toBeVisible({ timeout: 15_000 });
  await modal.getByRole('region', { name: /^collaborateurs$/i }).getByRole('button', { name: /^ajouter$/i }).click();
  const picker = page.getByRole('dialog', { name: /^collaborateurs$/i });
  await picker.getByText(bob.name).filter({ visible: true }).first().click();
  await picker.getByRole('button', { name: /^(confirmer|valider)$/i }).click();
  await modal.getByRole('button', { name: /^(sauvegarder|enregistrer)$/i }).click();
  await expect(modal).toBeHidden({ timeout: 15_000 });

  // Le partage est en base, lu sous la RLS de la propriétaire.
  await expect.poll(async () => {
    const { data } = await alice.client.from('shared_tasks').select('friend_id').eq('friend_id', bob.id);
    return data?.length ?? 0;
  }, { timeout: 15_000, message: 'aucune ligne shared_tasks pour Bob' }).toBe(1);

  // Rechargée, la tâche d'Alice porte toujours son partage.
  await reload(page);
  await tasksList(page).getByRole('row', { name: taskName, exact: true }).first().press('Enter');
  await expect(
    page.getByRole('dialog', { name: /modifier la tâche/i }).getByRole('region', { name: /^collaborateurs$/i }).getByText(bob.name),
  ).toBeVisible({ timeout: 15_000 });
  await expectNoErrorToast(page);

  // ── Bob : la tâche attend dans sa boîte de réception, puis il l'accepte ──
  const bobPage = await newSession(browser, baseURL);
  try {
    await loginViaUi(bobPage, bob);
    await goto(bobPage, '/tasks');
    // Avant acceptation, la tâche N'EST PAS dans sa liste (mig. 103).
    await expect(tasksList(bobPage)).toBeVisible({ timeout: 30_000 });
    await expect(bobPage.getByText(taskName, { exact: true })).toHaveCount(0);

    // La boîte de réception vit sur le tableau de bord, pas sur la page Tâches.
    await goto(bobPage, '/dashboard');
    await bobPage.getByRole('button', { name: /boîte de réception/i }).filter({ visible: true }).first().click();
    await bobPage.getByRole('button', { name: `Accepter la tâche partagée ${taskName}` }).click();

    // L'acceptation est écrite avant de quitter la page (sinon la requête est abandonnée).
    await expect.poll(async () => {
      const { data } = await bob.client.rpc('get_my_tasks');
      return (data as Array<{ name: string }> | null)?.some((t) => t.name === taskName) ?? false;
    }, { timeout: 20_000, message: 'la tâche acceptée n\'apparaît pas dans get_my_tasks() de Bob' }).toBe(true);

    await goto(bobPage, '/tasks');
    await expect(tasksList(bobPage).getByText(taskName, { exact: true }).filter({ visible: true }).first())
      .toBeVisible({ timeout: 30_000 });

    // Rechargée, la tâche acceptée est relue depuis la base.
    await reload(bobPage);
    await expect(tasksList(bobPage).getByText(taskName, { exact: true }).filter({ visible: true }).first())
      .toBeVisible({ timeout: 30_000 });
    const { data: mine } = await bob.client.rpc('get_my_tasks');
    expect((mine as Array<{ name: string }>).map((t) => t.name)).toContain(taskName);
  } catch (e) {
    // La capture automatique ne montre que la page d'Alice : on garde celle de Bob.
    await bobPage.screenshot({ path: testInfo.outputPath('bob.png') }).catch(() => undefined);
    throw e;
  } finally {
    await bobPage.context().close();
  }
});
