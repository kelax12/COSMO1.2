# OKR (`src/modules/okrs`)

**Quand lire** : en touchant `src/modules/okrs/**`, `kr_completions`, `/statistics`, le graphique « KR réalisés ». **Fait foi** : le code.
Règles transversales : [`../CLAUDE.md`](../CLAUDE.md).

## Journal append-only `kr_completions`

- 🔴 Quand un KR passe `completed: false → true`, les DEUX repositories insèrent une ligne dans `kr_completions` : `local.repository.ts → updateKeyResult` et `kr-journal.supabase.repository.ts → recordKRReps()` (appelé par `updateKeyResult` ET `updateKeyResultViaJsonb` de `supabase.repository.ts`). Sans elle le graphique du Dashboard reste à 0 en prod. ❌ Modifier sans vérifier le graphique, démo ET prod.
- ❌ Valider un calcul à deux implémentations (cliente, SQL) sur la seule démo.
- 🔴 La démo rejoue les cascades de la base : supprimer un OKR (`okr_id`) ou retirer un KR à l'édition (`kr_id`, mig. `037`) purge ses lignes (`dropJournal`). Sans elle, « Annuler » doublait le journal. Contrat : `src/test/contracts/__test__/okrs.contract.ts`.

## Progression écrite

- 🔴 `okrs.progress` s'écrit par `recalcProgress` seul (entier, 0 à 100, la base refuse le reste). `getProgress` (brut, au-delà de 100) : affichage.
- ✅ `useUpdateKeyResult` ramène un avancement négatif ou non fini à 0 avant écriture.

## Temps OKR (C-77)

- ✅ `get_work_time_stats` alimente `okrTime` (`/statistics`) ; elle lit `kr_completions` (mig. `136`), jamais `history`. Temps = Σ minutes estimées du KR par complétion.
- ⚠️ Un KR sans `estimated_time` compte 0 minute : c'est juste. ❌ Relire ce zéro comme une panne : ce qui donne un chiffre est une saisie de durée, pas du code.

## « Annuler » rend aussi le journal (C-01)

`kr_completions` cascade depuis `okrs` ET `key_results`. `useRestoreOkrWithJournal` (`restore-journal.hooks.ts`) capture les lignes AVANT le `delete`, recrée l'objectif sous SON id, puis rejoue le journal : l'ordre est impératif (un id neuf orpheline chaque ligne).

- 🔴 L'écriture appartient au REPOSITORY (`restoreCompletions`, dans `kr-journal.supabase.repository.ts`), à côté de `recordKRReps` ; ❌ un `create()` client (INSERT libre dans un journal append-only). La borne `MAX_REPS_PER_WRITE` (B18, cap 100/write) vit avec lui, jamais dupliquée dans le hook.
- ⚠️ Les ids des lignes de journal ne sont pas restaurés, voulu : seul le contenu (`kr_id`, `okr_id`, `completed_at`) alimente le graphique.
- ❌ Documenter une perte de données comme « limite acceptée » : un trou documenté reste un trou.
