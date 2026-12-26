# OKR (`src/modules/okrs`)

**Quand lire** : en touchant `src/modules/okrs/**`, `kr_completions`, `/statistics`, le graphique « KR réalisés ». **Fait foi** : le code.
Règles transversales : [`../CLAUDE.md`](../CLAUDE.md).

## Journal append-only `kr_completions`

- 🔴 Une ligne par unité gagnée, retirée quand la valeur baisse, écrite avec l'objectif dans la même transaction : `okr_journal` (mig. `296`) en base, `journalDelta` (`local.repository.ts`) en démo. Sans elle le graphique du Dashboard reste à 0 en prod. ❌ Modifier l'une sans l'autre, ni sans vérifier le graphique, démo ET prod.
- ❌ Valider un calcul à deux implémentations (cliente, SQL) sur la seule démo.
- 🔴 La démo rejoue les cascades de la base : supprimer un OKR (`okr_id`) ou retirer un KR à l'édition (`kr_id`, mig. `037`) purge ses lignes. Sans elle, « Annuler » doublait le journal. Contrat : `src/test/contracts/__test__/okrs.contract.ts`.

## Écriture : tout ou rien (mig. `296`)

- 🔴 `create`, `update`, `updateKeyResult` = un appel RPC (`create_okr`, `update_okr`, `advance_key_result`). ❌ Revenir à plusieurs requêtes : une coupure laisse un objectif à moitié écrit.
- ✅ `step` (boutons ±) : écart ajouté à la valeur enregistrée. `currentValue` seul (saisie) : valeur absolue.
- ✅ `openedKrValues` à l'édition : une valeur non retouchée garde celle de la base ; un KR ajouté ailleurs n'est pas retiré.
- ⚠️ Ces RPC viennent de la mig. `296`, en production : sur une base qui ne l'a pas (préprod, pile locale en retard), toute écriture d'OKR échoue en `PGRST202`, sans rien écrire.

## Archiver : un geste, jamais un calcul (mig. `303`)

- 🔴 `okrs.completed` = archivé. ❌ Le déduire des résultats clés, en base ou en démo : `updateKeyResult` ne l'écrit pas.
- ✅ `canArchive` (`src/pages/okr/okr-page-logic.ts`) propose le bouton : tout est atteint, ou date de fin dépassée. Écriture : `update` avec `completed`.

## Progression écrite

- 🔴 `okrs.progress` s'écrit par `recalcProgress` et son miroir SQL `okr_progress` seuls (entier, 0 à 100, la base refuse le reste). `getProgress` (brut, au-delà de 100) : affichage.
- ✅ `useUpdateKeyResult` ramène un avancement négatif ou non fini à 0 avant écriture.

## Temps OKR (C-77)

- ✅ `get_work_time_stats` alimente `okrTime` (`/statistics`) ; elle lit `kr_completions` (mig. `136`), jamais `history`. Temps = Σ minutes estimées du KR par complétion.
- ⚠️ Un KR sans `estimated_time` compte 0 minute : c'est juste. ❌ Relire ce zéro comme une panne : ce qui donne un chiffre est une saisie de durée, pas du code.

## « Annuler » rend aussi le journal (C-01)

`kr_completions` cascade depuis `okrs` ET `key_results`. `useRestoreOkrWithJournal` (`restore-journal.hooks.ts`) capture les lignes AVANT le `delete`, puis recrée l'objectif sous SON id avec son journal, en un appel : `create(…, { restoreId, completions })`.

- 🔴 L'écriture appartient au REPOSITORY OKR ; ❌ un INSERT client libre dans un journal append-only. La borne `MAX_REPS_PER_WRITE` (B18, cap 100/write) vit avec lui, jamais dupliquée dans le hook.
- ⚠️ Les ids des lignes de journal ne sont pas restaurés, voulu : seul le contenu (`kr_id`, `okr_id`, `completed_at`) alimente le graphique.
- ❌ Documenter une perte de données comme « limite acceptée » : un trou documenté reste un trou.
