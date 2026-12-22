# Proposition de fonctionnalité · Liens et fichiers (mode entreprise)

> Gabarit : [`GABARIT.md`](./GABARIT.md), règles : [ADR 0013](../adr/0013-validation-d-usage-avant-toute-fonctionnalite-longue.md), [ADR 0020](../adr/0020-definition-of-done-et-gel-fonctionnel.md).
> Les points « Décision Dn » sont tranchés, voir en fin de fichier. ❌ Pas de code avant la maquette complète (rubrique 3).

- **Titre** : des liens, puis des fichiers, sur les tâches et les projets d'entreprise
- **Auteur** et **date** : Axel avec Claude, 2026-12-22
- **Estimation** : 9 jours, à la louche : 3 pour les liens, 6 pour les fichiers
- **Statut** : validée par Axel le 2026-12-22 pour les **liens** ; les fichiers se décident après lecture de la mesure (D8)

## En bref

1. **Livrer les liens seuls d'abord.** Aucun stockage, aucun quota, et ils couvrent Drive, Figma ou Notion.
2. **Puis les fichiers**, 5 Mo chacun, 100 Mo par organisation, arrêt des envois à 700 Mo pour toute l'app. L'offre gratuite tient, mais elle est petite : un gros document reste un lien.
3. **Une seule table**, `team_attachments`, pour les liens et les fichiers. Voir la tâche ou le projet donne le droit de voir ses pièces, rien d'autre. Le lot 11 s'y accroche avec une colonne.

## 1. Problème

Sur une tâche ou un projet d'entreprise, on ne peut rattacher ni document ni lien. Aujourd'hui, la personne colle une adresse dans la description, un commentaire ou le chat du projet. Dans les deux derniers, le texte s'affiche tel quel, sans lien cliquable (`TaskCommentsSection.tsx`, `ProjectChat.tsx`), et l'adresse se perd dans le fil.

## 2. Preuve d'usage

**Aucune.** Ni demande d'utilisateur, ni chiffre d'usage connu de cette proposition. L'idée vient de l'audit du mode entreprise, puis d'Axel, qui l'a retenue le 2026-12-22. Personne n'a compté les adresses déjà collées dans les commentaires. Livrer les liens d'abord limite ce risque : si personne n'ajoute de lien, les 6 jours de fichiers ne se dépensent pas.

## 3. Maquette

**Incomplète.** Une seule esquisse existe, montrée à Axel avec l'ancienne fiche de tâche : un bloc « Fichiers et liens », une ligne par pièce, une zone « Déposer un fichier ou coller un lien ». Il manque le projet, le mobile, les refus (trop lourd, type refusé, quota plein) et l'état vide. À montrer dans la conversation avant le premier commit.

Comportement proposé :

- Un champ : on colle une adresse, elle s'ajoute. Un nom facultatif ; sinon, le nom du site s'affiche.
- Une ligne : icône du type, nom, poids ou site, auteur, date. Un clic ouvre le lien ou télécharge le fichier.
- ❌ Ni aperçu, ni vignette, ni dossier, ni version : chaque aperçu consommerait le trafic gratuit.

## 4. Test auprès de N utilisateurs

- **N** : 0, aucun test fait. Axel en dispense les liens, exception assumée à l'ADR 0013 (**Décision D7**). Le test à 5 utilisateurs reste dû avant les fichiers.
- **Tâche à donner** : « Rattachez à cette tâche le document dont l'équipe a besoin, puis retrouvez-le depuis un autre compte. »
- **Réussites, blocages** : rien à rapporter.

## 5. Mesure d'activation

- **Action clé** : ajouter une pièce, puis qu'une **autre** personne de l'organisation l'ouvre. L'ouverture n'est pas enregistrée : la mesurer demanderait une trace par personne, refusée ici. On mesure donc l'ajout seul.
- **Part visée** : 20 % des organisations actives ont au moins 3 liens, 30 jours après la mise en ligne. Seuil choisi sans référence.
- **Mesure** : comptage dans `team_attachments`, sans script tiers (ADR 0007).
- **Date de lecture** : 30 jours après la mise en ligne des liens, date écrite ici ce jour-là.

## 6. Critère d'abandon

- **Seuil** : sous 20 %, les fichiers ne se construisent pas. Sous 5 %, les liens se retirent aussi.
- **Ce que le retrait emporte** : `src/modules/team-attachments/`, `src/components/organization/attachments/`, la table, le bucket, les deux fonctions Edge, la tâche planifiée, les clés `lot10Fichiers`, les lignes RGPD.
- **Qui décide** : Axel. Mesure et seuil sont gardés (**Décision D7**).

## Ce que l'offre gratuite permet

Documentation officielle de Supabase, lue le **2026-12-22**.

| Limite gratuite | Valeur | Conséquence |
|---|---|---|
| [Stockage](https://supabase.com/docs/guides/platform/manage-your-usage/storage-size) | 1 Go, tous projets Supabase réunis | Partagé avec les avatars, les images du partage hebdo et une éventuelle préproduction |
| [Trafic sortant](https://supabase.com/docs/guides/platform/manage-your-usage/egress) | 5 Go par mois, plus 5 Go en cache | **Partagé avec la base et la connexion.** 1 000 téléchargements de 5 Mo l'épuisent. |
| [Taille d'un fichier](https://supabase.com/docs/guides/storage/uploads/file-limits) | 50 Mo au plus | Notre plafond est bien en dessous |
| [Fonctions Edge](https://supabase.com/docs/guides/functions/pricing) | 500 000 appels par mois, [256 Mo de mémoire](https://supabase.com/docs/guides/functions/limits) | Un appel par envoi : large |
| [Vignettes](https://supabase.com/docs/guides/storage/serving/image-transformations) | Forfait Pro seulement | Pas de vignettes |
| [Sauvegardes](https://supabase.com/docs/guides/platform/backups) | N'incluent pas les fichiers | Voir « Limites assumées » |

🔴 [Dépasser durablement](https://supabase.com/docs/guides/platform/billing-faq#fair-use-policy) peut faire répondre **toute** l'API par une erreur 402 : l'app perso et l'entreprise tomberaient ensemble. D'où des plafonds bas, tenus par le serveur.

L'occupation réelle du stockage et du trafic n'a **pas** été mesurée ici : Axel la lit sur la page « Usage » de Supabase avant l'étape des fichiers.

### Plafonds recommandés (Décision D2)

| Plafond | Valeur | Pourquoi |
|---|---|---|
| Par fichier | 5 Mo | Couvre un PDF ou un tableur courant. Au-delà, un lien. |
| Par organisation | 100 Mo, corbeille comprise | Au moins 20 fichiers. Identique pour tous les paliers : rien à vendre ni à expliquer. |
| Toute l'app | 700 Mo réels, tous buckets | Arrêt des envois avant le gigaoctet. Atteint par **7 organisations pleines** : c'est la vraie limite de ce choix. |
| Par élément | 20 pièces, liens compris | Évite la tâche qui sert de disque |
| Par personne | 30 envois par heure | `supabase/functions/_shared/rate-limit.ts`, déjà en place |

Le trafic sortant n'a pas de plafond possible dans l'app : il se surveille sur la page « Usage ».

## Types acceptés (Décision D3)

Liste fermée : tout le reste est refusé.

- ✅ `pdf`, `docx`, `xlsx`, `pptx`, `odt`, `ods`, `odp`, `csv`, `txt`, `png`, `jpg`, `webp`, `gif`.
- ❌ `svg` et `html` (peuvent exécuter du code), programmes et scripts, archives `zip`, Office à macros (`docm`, `xlsm`) et anciens formats (`doc`, `xls`), audio, vidéo.

Le type annoncé par le navigateur ne prouve rien. Le serveur vérifie l'extension **et** les premiers octets, puis choisit lui-même le type enregistré. Le bucket répète la liste et la taille. Aucun antivirus : un PDF piégé passerait, comme par e-mail.

## Qui voit, qui ajoute, qui retire (Décision D1)

| Geste | Qui | Règle existante réutilisée |
|---|---|---|
| Voir, ouvrir | Quiconque voit la tâche ou le projet | `can_access_team_task`, `can_access_team_project` |
| Ajouter | Les mêmes, comme pour un commentaire | Policy de `team_task_comments` et de `team_project_messages` |
| Retirer | L'auteur, un responsable du projet, un administrateur | `team_projects.owner_id` ou `my_project_role(...) = 'lead'`, `is_org_admin` |

Un membre suspendu ou à l'accès expiré ne voit rien : ces fonctions passent déjà par `is_org_member`. Exiger le droit de modifier un projet pour y joindre une pièce écarterait la plupart des membres, qui n'ont pas `project.edit` par défaut. Sur un projet archivé, l'écran est en lecture seule, comme le chat.

## Base de données

Trois migrations, écrites sans être appliquées. Le lot 11 commence à `288`.

### `285` : la table et les liens

> Livré autrement : `supabase/migration-differee/285_team_attachments.sql` fait foi. Pas de `kind` (une seule valeur possible), `title` facultatif, auteur posé par la base, lecteur du projet sans droit d'ajout.

```sql
CREATE TABLE public.team_attachments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  task_id    uuid REFERENCES public.team_tasks(id)    ON DELETE CASCADE,
  project_id uuid REFERENCES public.team_projects(id) ON DELETE CASCADE,
  author_id  uuid REFERENCES auth.users(id)           ON DELETE SET NULL,
  kind       text NOT NULL CHECK (kind IN ('link')),
  name       text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
  url        text CHECK (url ~* '^https?://[^\s]+$' AND char_length(url) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT team_attachments_one_parent CHECK (num_nonnulls(task_id, project_id) = 1),
  CONSTRAINT team_attachments_content    CHECK (kind = 'link' AND url IS NOT NULL)
);
```

- Index sur `task_id`, `project_id`, `org_id` et `author_id`. Rien pour `anon`.
- RLS, une policy par action : SELECT, INSERT et DELETE selon le tableau ci-dessus. INSERT exige aussi `kind = 'link'`, `author_id = (select auth.uid())` et un `org_id` égal à celui du parent. **Pas d'UPDATE** : on retire et on ajoute.
- Plafond de 20 : trigger `BEFORE INSERT`, avec verrou par élément pour que deux ajouts simultanés ne le dépassent pas.
- Lecture directe d'un seul élément à la fois, comme les commentaires : pas de liste d'organisation, donc pas de RPC de lecture.
- Côté écran, `http` et `https` seulement, jamais `javascript:`. Ouverture dans un nouvel onglet avec `rel="noopener noreferrer"`. Le serveur ne visite **jamais** l'adresse : ni titre, ni aperçu.

### `286` : les fichiers

- `kind` accepte `'file'` ; colonnes `storage_path` (unique), `size_bytes`, `mime_type` ; contrainte de contenu élargie : un lien a une adresse, un fichier a un chemin et un poids, jamais les deux.
- Bucket **privé** `team-files`, 5 Mo, liste de types. Chemin `<org_id>/<id>` : aucun nom de fichier dans le chemin.
- `authenticated` ne peut pas insérer `kind = 'file'` : sinon, une ligne pourrait déclarer un faux poids. Seule `register_team_file`, exécutable par `service_role`, l'écrit, sous verrou, après contrôle des plafonds.
- Lecture du bucket : élargir le `OR` de `storage_owner_read` (mig. `269`), car une seule policy par action est permise :

```sql
OR (bucket_id = 'team-files'
    AND EXISTS (SELECT 1 FROM public.team_attachments a WHERE a.storage_path = name))
```

🔴 Cette sous-requête s'exécute sous la RLS de l'appelant : le bucket hérite exactement des droits de la table. Aucune seconde règle à tenir à jour, y compris pour le lot 11.

- Aucune policy d'écriture sur ce bucket : seul le serveur y écrit et y efface.

### `287` : le nettoyage quotidien

`list_orphan_team_files()`, réservée à `service_role`, une entrée de plus dans `cron_invoke` (mig. `245`) et une tâche `pg_cron` quotidienne.

### Preuves

`supabase/proofs/285.proof.sql` à `287.proof.sql`, acteur par acteur : membre qui voit, membre d'une équipe voisine, administrateur, membre suspendu, autre organisation, `anon`. Cas clés : tâche à la corbeille, plafond atteint, insertion directe d'un faux fichier refusée. À jouer en préproduction par Axel.

## Envoi et téléchargement

**Envoi** : une fonction Edge `team-files`, qui reçoit le fichier.

1. Vérifie la session, puis le droit sur l'élément **avec le jeton de la personne**.
2. Vérifie poids réel, extension, premiers octets et fréquence.
3. Dépose l'objet, puis appelle `register_team_file`. Refus ou erreur : l'objet est retiré aussitôt.

Pourquoi pas un envoi direct du navigateur vers le stockage ? Plus simple au départ, mais l'objet appartiendrait à la personne, et [Supabase refuse de supprimer un compte qui possède des fichiers](https://supabase.com/docs/guides/auth/managing-user-data#deleting-users) : la suppression de compte casserait. Déposé par le serveur, l'objet [n'a pas de propriétaire](https://supabase.com/docs/guides/storage/security/ownership). 🔴 À prouver sur une base de test avant le reste de l'étape.

**Téléchargement** : lien signé demandé au clic par la personne, valable **60 secondes**, toujours en téléchargement, jamais affiché dans l'app. Il n'est ni stocké ni envoyé par e-mail. Pendant ces 60 secondes, qui possède le lien peut l'ouvrir. Une adresse durable dans COSMO est celle de la tâche.

## Suppression, corbeille, fichiers orphelins (Décision D4)

| Événement | Effet |
|---|---|
| Pièce retirée | Invisible tout de suite, fichier effacé au prochain nettoyage. Confirmation pour un fichier, « Annuler » pour un lien. |
| Tâche à la corbeille | Pièces invisibles : `can_access_team_task` exclut déjà ces tâches. Rien n'est effacé, tout revient avec la tâche. |
| Corbeille purgée (30 jours), projet purgé, organisation supprimée | Lignes effacées par cascade, fichiers au prochain nettoyage |

**Un seul mécanisme** : chaque nuit, tout objet de `team-files` sans ligne et vieux de plus de 24 heures est effacé. Il couvre tous les cas, y compris un envoi interrompu. Il passe par l'API de stockage, car [un effacement en SQL laisserait le fichier en place](https://supabase.com/docs/guides/storage/management/delete-objects). Le délai annoncé est donc de **48 heures au plus**.

🔴 Garde-fou : au-delà de 200 objets ou de 20 % du bucket en une nuit, rien n'est effacé et une alerte part (`_shared/alert.ts`). Sinon, une restauration de la base à une date ancienne ferait effacer tous les fichiers récents. Conséquence : la suppression d'une grosse organisation peut demander une validation manuelle.

## RGPD, export, suppression du compte (Décision D5)

- **Suppression du compte ou départ** : les pièces restent à l'organisation, sans nom d'auteur, comme les commentaires (`ON DELETE SET NULL`). `delete-account` n'est pas modifiée. La personne peut retirer ses pièces avant de partir.
- **Export personnel** : un tableau de plus dans « Tout exporter » (`src/lib/csv-export.ts`) avec les pièces ajoutées par la personne : nom, adresse, date. Les fichiers eux-mêmes se téléchargent depuis la tâche. Le filtre sur l'auteur est obligatoire : la RLS montre aussi les pièces des autres.
- **Conservation** : celle de la tâche ou du projet, plus 48 heures.
- **Contenu** : un fichier peut contenir des données sensibles ou la position d'une photo. COSMO ne les lit pas et ne les retire pas. Une phrase le rappelle près du bouton d'envoi.
- **Textes** : `docs/RGPD.md`, `docs/RGPD-REGISTRE.md` (T4), politique de confidentialité, `docs/SECURITY.md`. Axel relit la politique. Aucun nouveau sous-traitant.
- ❌ Les adresses et noms de pièces n'entrent ni dans les webhooks, ni dans les e-mails, ni dans Sentry.

## Mode démo (Décision D6)

- **Liens** : `localStorage`, clé `cosmo_team_attachments`, mêmes règles et mêmes refus.
- **Fichiers** : la fiche (nom, poids, type) va dans `localStorage`, le **contenu reste en mémoire**, 20 Mo au plus. Après rechargement, la ligne reste et le clic répond : « La démo ne conserve pas le contenu des fichiers. »
- Pas d'IndexedDB : le dépôt n'en a aucun usage, et `clearDemoStorage` ne le viderait pas.
- Jeu d'exemple : deux liens et un petit fichier texte généré, donc téléchargeable même après rechargement.

## Accroche pour le lot 11 (messages)

Le lot 11 ajoute un parent, pas une seconde table de fichiers :

1. colonne `message_id`, en cascade avec le message, et `team_attachments_one_parent` élargie à trois parents ;
2. une branche dans les policies : voir et ajouter réservés aux **deux personnes** du message ;
3. 🔴 le retrait par un administrateur ou un responsable reste limité aux pièces de tâche ou de projet. Un administrateur ne voit pas une pièce de message ;
4. rien à changer dans la policy du bucket, le nettoyage ou le téléchargement : ils suivent la table.

- La fonction Edge reçoit `{ parent: 'task' | 'project', parentId }` : `'message'` s'ajoute là, avec sa vérification de droit.
- Côté écran : `AttachmentRow` et `AttachmentAdder` ne connaissent pas leur parent, donc se réutilisent tels quels.
- Le poids des pièces de message compte dans les 100 Mo. Un administrateur voit le **total** de l'organisation, jamais le détail.
- Si les messages passent avant les fichiers, seule `285` est nécessaire : un message pourra porter un lien.
- À trancher dans le lot 11 : le sort d'une pièce quand une des deux personnes supprime son compte.

## Étapes de code

Un commit par étape. **Arrêt après l'étape 4** : liens en ligne, puis lecture de la mesure (**Décision D8**).

| # | Étape | Fichiers |
|---|---|---|
| 1 | Règles pures et tests : adresse, nom affiché, types, poids | `src/modules/team-attachments/` : `types.ts`, `rules.ts`, `rules.test.ts` |
| 2 | Migration `285` et preuve, test RLS | `supabase/migration/`, `supabase/proofs/`, `e2e/rls/` |
| 3 | Liens, deux modes | `team-attachments/` : `repository.ts`, `local.repository.ts`, `supabase.repository.ts`, `hooks.ts`, `index.ts` ; `src/lib/demo-repositories.ts`, `src/lib/repository.factory.ts` |
| 4 | Écran, export, RGPD, traductions fr/en/hr | `src/components/organization/attachments/`, `TeamTaskMoreDetails.tsx`, `src/lib/csv-export.ts`, `src/pages/settings/DataTab.tsx`, décisions de `check-erasure-coverage.mjs` et `check-portability-export.mjs`, `docs/`, `src/locales/` (objet `lot10Fichiers`) |
| 5 | Migrations `286` et `287`, preuves | `supabase/migration/`, `supabase/proofs/` |
| 6 | Envoi et nettoyage | `supabase/functions/team-files/` et `team-files-purge/`, `supabase/config.toml`, `_shared/` (types et premiers octets, testés par Vitest) |
| 7 | Fichiers à l'écran, deux modes, textes RGPD | Fichiers des étapes 3 et 4 |

- `TeamTaskMoreDetails.tsx` est déjà chargé à la demande : le poids de la fiche de tâche ne bouge pas.
- Deux fonctions Edge, car `verify_jwt` se règle par fonction : `team-files` (envoi, session exigée) et `team-files-purge` (nettoyage, `x-cron-secret`).
- `schema.sql`, `rpc-inventory.md` et `database.types.ts` se régénèrent avec Docker ou par une poussée sur `noyau/` : à l'assemblage.
- 🔴 Ordre de mise en ligne : migrations, **puis** fonctions Edge, **puis** front.

**À raccorder à l'assemblage**, sans y toucher dans ce lot : `ProjectDetailPage.tsx`, poser `<AttachmentsSection projectId={project.id} orgId={project.orgId} readOnly={archived} />` entre `ProjectHealthSection` et `ProjectChat`.

## Limites assumées

- **Les fichiers ne sont pas sauvegardés.** `db-backup.yml` copie la base, pas le stockage. Un fichier effacé par erreur est perdu. À écrire dans l'aide.
- Pas d'antivirus, pas d'aperçu, pas de modification en ligne.
- Un lien vers Drive ne donne aucun droit sur Drive : COSMO n'y peut rien.
- Sept organisations pleines arrêtent les envois pour toutes. Il faudra alors baisser le quota ou changer de forfait : décision d'Axel, jamais automatique.

## Hors périmètre

Connexion à Drive ou OneDrive, dossiers, versions, recherche dans les fichiers, pièces sur les OKR ou les commentaires, notification d'ajout, quota par palier payant, mode perso.

## Décision et suite

Réponse d'Axel le 2026-12-22 : **D1 à D8 acceptées** telles que recommandées.

| # | Question | Recommandation |
|---|---|---|
| D1 | Qui ajoute, qui retire ? | Ajoute : quiconque voit l'élément. Retire : l'auteur, un responsable du projet, un administrateur. |
| D2 | Quels plafonds ? | 5 Mo par fichier, 100 Mo par organisation, arrêt à 700 Mo pour l'app, 20 pièces par élément. |
| D3 | Quels types ? | Liste fermée : PDF, Office sans macro, OpenDocument, texte, images. Ni archive, ni vidéo. |
| D4 | Effacement réel sous 48 heures, sans sauvegarde des fichiers ? | Oui, écrit clairement dans l'aide et la politique de confidentialité. |
| D5 | Que deviennent les pièces d'une personne partie ? | Elles restent à l'organisation, sans nom d'auteur, comme les commentaires. |
| D6 | Démo : contenu des fichiers perdu au rechargement ? | Oui, avec un message clair. |
| D7 | Test à 5 utilisateurs, mesure et seuil ? | Garder la mesure : elle décide des 6 jours de fichiers. Dispenser du test pour les liens seulement. |
| D8 | S'arrêter après les liens ? | Oui : les mettre en ligne, lire la mesure 30 jours plus tard, puis décider des fichiers. |

**Go** le 2026-12-22 pour les liens (étapes 1 à 4), après la maquette. Les fichiers (étapes 5 à 7) attendent la mesure et un nouvel accord. Migrations et mise en ligne restent des accords séparés.
