# Projets et tâches d'entreprise (`src/modules/team-projects`)

**Quand lire** : en touchant `src/modules/team-projects/**`. Aucun lien avec le module perso `tasks` : tables `team_*`, types à part. **Fait foi** : le code.
Règles transversales : [`../CLAUDE.md`](../CLAUDE.md) ; droits : [`../organizations/CLAUDE.md`](../organizations/CLAUDE.md).

## Où est quoi

La classe `SupabaseTeamProjectsRepository` délègue en une ligne par méthode (plafond de 600 lignes par fichier, `src/architecture.guard.test.ts`).

| Sujet | Supabase | Démo | Mig. |
|---|---|---|---|
| Projets, tâches, corbeille | `supabase.repository.ts` (+ `supabase.mappers.ts`) | `local.repository.ts` | 091, 113, 152 |
| Membres d'un projet, chiffres serveur | `supabase.access.ts` | `local.access.ts` | 190, 191 |
| Dépendances de projets, équipes associées | `supabase.portfolio.ts`, `audience.repository.ts` | `local.portfolio.ts` | 153, 164 |
| Historique d'une tâche | `supabase.activity.ts` | `local.activity.ts` | 094 |
| Sous-tâches | `supabase.repository.ts` | `local.subtasks.ts` | 092 |
| Statut propre au projet, automatisations | triggers en base | `local.task-rules.ts` | 197, 198 |
| Suivre une tâche ou un projet | `follows.supabase.repository.ts` | `follows.local.repository.ts` (interface `follows.repository.ts`) | 162 |
| Chat d'un projet | `messages.supabase.repository.ts` | `messages.local.repository.ts` (interface `messages.repository.ts`) | 220, non-lus 274 |
| Historique de santé | `supabase.health.ts` | `local.health.ts` | 274 (différée) |
| Décision du validateur | `supabase.review.ts` | `local.review.ts` | 282 (différée) |
| Seeds démo (« Nova Studio ») | | `local.seed.ts` | |

## Règles

- 🔴 Lire par les RPC, jamais par la table : `get_my_team_tasks`, `get_my_team_projects`, `get_my_team_task_dependencies`, `get_my_team_project_dependencies`, `get_my_team_project_members` (la policy `can_access_team_project(<colonne>)` n'est pas indexable). Accès direct toléré : écriture, lecture par clé primaire. → [`../CLAUDE.md`](../CLAUDE.md) § Lecture.
- ❌ `.delete()` d'une tâche : `trash_team_task` → `restore_team_task` / `purge_team_task` (mig. 152), conservée `TEAM_TASK_TRASH_DAYS` jours ; un DELETE emporte commentaires, sous-tâches, historique. L'autorisation est dans la RPC (`task.deleteAny` ou créateur).
- 🔴 La démo rejoue les triggers : toute règle ajoutée en base (trigger, garde de cycle, unicité, comptage) a son miroir dans le `local.*.ts` du sujet.
- ⚠️ `useTeamTasks` est monté par des surfaces PERMANENTES (`CommandPalette`, `TaskTable`, vue « Aujourd'hui ») : son `refetchInterval` de 20 s n'existe qu'avec `live: true`, jamais inconditionnel (`../polling.guard.test.ts`).
- ⚠️ Lecture plafonnée à `TEAM_TASKS_READ_LIMIT` ; au-delà `useTeamTaskSlice` / `useTeamTaskWorkingSet` paginent. Leurs filtres entrent dans la clé de cache : dates figées au début du jour, `ids` triés, jamais `new Date()`.
- ❌ Réexporter le dépôt démo ou les schémas zod depuis `index.ts` (chunk d'entrée) : fabrique `src/lib/demo-repositories.ts`, `@/lib/validation/lazy`.
- ❌ Seeds avec `Math.random()` ; français de référence, anglais en recouvrement ([`src/i18n/CLAUDE.md`](../../i18n/CLAUDE.md)).
- ❌ Restaurer un commentaire par recréation : `restore-comment.hooks.ts` (id d'origine, R-08).
- ⚠️ Mig. `274` non appliquée : `getProjectHealthPoints` et `getUnreadCount` rendent `null` (« indisponible », jamais « vide »), l'écran masque frise et repère, et `ProjectCheckin` commence la note par les faits datés, car la mig. 190 ne date que les changements. Appliquée : chaque point est daté et gardé par la base (santé, date, auteur), la note ne porte que le commentaire.
- ❌ Jamais changer `health` sans envoyer `healthNote` (`null` pour l'effacer) : la note d'une autre personne resterait sous la nouvelle santé.
- ❌ Jamais écrire un point de santé depuis le client : il naît de `updateProject` (trigger). Seuls `42P01`, `PGRST205`, `42883`, `PGRST202` valent « absent » (`schema-missing.ts`).
- 🔴 Le validateur désigné décide par `decideTaskReview` (RPC `decide_team_task_review`), jamais par `updateTask` : la policy ne le connaît pas. Mig. `282` non appliquée : `canDecideAsValidator` rend `false`, l'écran garde « Voir la fiche ». ❌ Élargir `team_tasks_update` à `validator_id` (ouvrirait titre, échéance, assignés).
- ⚠️ Étiquettes (mig. 093) : retirées de l'interface, tables conservées. Ne pas les recâbler sans décision.

## Liens (`src/modules/team-attachments`, mig. 285 différée)

- Corbeille : les liens suivent la tâche (cachés, puis rendus ou effacés avec elle). Duplication et modèle de projet : aucun lien copié. Une tâche d'équipe ne se répète pas ; si elle le fait un jour, les liens ne se recopient pas.
- Ajoute : qui voit l'élément, sauf le rôle `viewer` (un admin passe, comme pour une tâche) ; projet archivé : lecture seule. Retire : auteur, propriétaire ou `lead`, admin. Miroir : `linkRights`.
- 🔴 Une adresse passe par `normalizeUrl` à la saisie, `safeHref` à l'affichage, une contrainte en base. ❌ Jamais d'appel vers le site visé (titre, icône, aperçu).
- 🔴 Un retrait ne part que par `flushRemovals` (`removal-queue.ts`) : c'est ce qui évite la perte et le double envoi.
- ⚠️ Mig. `285` absente : `getLinks` rend `null`, le bloc se masque. Le jour où elle passe dans `supabase/migration/` : décisions `check:portability`, types générés, et `teamLinksContract` à brancher dans `e2e/rls/contrats.test.ts`.
