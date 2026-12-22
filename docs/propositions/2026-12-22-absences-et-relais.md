# Proposition de fonctionnalité · Absences et relais (mode entreprise)

> Gabarit : [`GABARIT.md`](./GABARIT.md), règles : [ADR 0013](../adr/0013-validation-d-usage-avant-toute-fonctionnalite-longue.md), [ADR 0020](../adr/0020-definition-of-done-et-gel-fonctionnel.md).
> ❌ Aucun code ni migration avant l'accord d'Axel. Les points « Décision Dn » sont les seuls à trancher, listés en fin de fichier.

- **Titre** : absences d'un membre et relais de son travail
- **Auteur** et **date** : Axel avec Claude, 2026-12-22
- **Estimation** : 6 jours, à la louche, contrôle des écrans et preuve SQL compris
- **Statut** : proposée (D1 à D5 acceptées par Axel le 2026-12-22, D6 refusée)

## 1. Problème

Quand une personne s'absente, rien dans COSMO ne le dit. Ses tâches arrivent à échéance pendant son absence, on lui en confie de nouvelles, et ses projets se terminent sans responsable présent. Aujourd'hui, il faut ouvrir ses tâches une par une pour les réassigner. Seul outil groupé : l'assistant de départ (`OffboardMemberDialog.tsx`), réservé aux administrateurs, qui donne tout à une seule personne sans regarder les dates.

## 2. Preuve d'usage

Aucune demande d'utilisateur ni aucun chiffre ne l'établit à ce jour. La fonctionnalité vient d'une décision d'Axel, après l'audit du mode entreprise. Le risque de construire sans usage est donc réel : les rubriques 5 et 6 servent à le borner.

## 3. Maquette

Deux maquettes validées par Axel dans la conversation :

1. **Emploi du temps du membre** : bouton « Absence », petite fenêtre « Du / Au », journées grisées portant « Absent », et « Absent du ... au ... » sous le nom dans le choix d'un responsable.
2. **« Qui prend le relais ? »** : une ligne par élément, avec avatar et nom du remplaçant. Un clic déplie les choix sous la ligne. En bas : « Ne rien changer » et « Valider ». Aucun menu déroulant.

Elles ne montrent pas : le mobile, la modification et la suppression d'une absence, la demande aux administrateurs, une ligne sans candidat. Ces écrans suivent les mêmes composants et seront montrés pendant le code.

## 4. Test auprès de N utilisateurs

- **N** : 0. Axel a dispensé ce lot du test à 5 utilisateurs, pas de la proposition. C'est une exception à l'ADR 0013, qu'il assume.
- **Tâche donnée, réussites, blocages** : sans objet.
- **Conséquence** : la mesure de la rubrique 5 est le premier vrai signal.

## 5. Mesure d'activation

> Refusée par Axel (D6), à remplacer ou à retirer. Le texte ci-dessous n'engage plus rien.

- **Action clé** : déclarer une absence.
- **Part visée** : 30 % des organisations actives d'au moins 3 membres ont une absence déclarée.
- **Comment c'est mesuré** : comptage dans `org_absences` lancé par Axel, sans script tiers (ADR 0007). La purge à 30 jours limite la lecture aux absences récentes ou à venir. Le nombre de relais validés n'est pas mesuré : il faudrait stocker une donnée de plus.
- **Date de lecture** : 2027-04-30, à condition que le lot soit en production avant fin février.

## 6. Critère d'abandon

> Refusé par Axel (D6), même remarque.

- **Seuil** : moins de 10 % à la date de lecture. Avec moins de 5 organisations concernées, le pourcentage ne dit rien : Axel décide sur retours directs.
- **Ce que le retrait emporte** : `src/modules/org-absences/`, `src/components/organization/absences/`, la table, ses fonctions et sa purge (nouvelle migration), les clés `lot9Absences`, l'export et les lignes RGPD.
- **Qui décide** : Axel.

## Règles déjà décidées (non rouvertes)

- Une absence : deux dates inclusives, **aucun motif**, aucun champ libre.
- Visible dans l'emploi du temps actuel du membre et dans le choix d'un responsable, nulle part ailleurs.
- Éléments listés : tâches non terminées à échéance dans la période, tâches déjà en retard, projets dont la personne est responsable et qui finissent dans la période. Rien à couvrir : pas d'étape.
- Par ligne : remplaçant proposé, autre personne, reporter (tâche seulement), ou laisser.
- Rien n'est modifié avant « Valider ». Modifier ou supprimer une absence n'annule aucune réassignation.

## Ce que le code actuel empêche

| # | Constat vérifié | Conséquence |
|---|---|---|
| 1 | Un membre ne voit pas l'onglet Agenda de sa propre fiche : `canSeeAgenda` exclut soi-même (`MemberDirectory.tsx`, `DeepMemberSheet.tsx`). Il n'atteint son emploi du temps d'entreprise que par « Assigner l'événement » sur une tâche. | Il ne pourrait pas déclarer sa propre absence. Il faut lui ouvrir cet onglet (**Décision D2**). La RLS `events` lui donne déjà accès à ses événements. |
| 2 | Le responsable d'un projet ne peut pas le transmettre sans le droit `project.edit` (trigger `enforce_team_project_edit_scope`). Ce droit n'est pas dans le défaut d'un membre (`org_member_default_perm` : `task.create`, `task.editAny`). | Pour un membre ordinaire, les tâches se confient tout de suite et **les projets passent par les administrateurs**. Ce cas mixte est le cas normal, pas l'exception. |
| 3 | `notify_task_assignment` prévient bien chaque nouvel assigné d'une tâche. **Aucune** notification n'existe pour un projet confié (contrainte `org_notifications_kind_check`). | La règle « prévenu par les notifications existantes » tient pour les tâches, pas pour les projets (**Décision D5**). |
| 4 | `get_team_member_workload` compte les tâches ouvertes que **l'appelant** peut lire. | « Le moins de tâches ouvertes » est exact pour un administrateur, partiel pour un membre. Acceptable : sinon il faudrait révéler la charge cachée des autres. |

## Qui voit, qui crée (Décision D1)

**Recommandation**

| Geste | Qui |
|---|---|
| Voir une absence en cours ou à venir (dates seules) | Tout membre actif de l'organisation : sans cela, le choix d'un responsable ne peut rien dire. |
| Voir une absence passée | La personne et les administrateurs. |
| Déclarer, modifier, supprimer | La personne pour elle-même, un administrateur pour tous. |

Un responsable d'équipe ne déclare pas pour les autres : dans COSMO, encadrer n'ouvre aucun droit (mig. `229`). Un membre suspendu ne voit et ne crée rien (`is_org_member`). Un invité à accès limité voit les dates, comme il voit déjà l'annuaire.

## Conservation, export, suppression (Décision D3)

- **Conservation** : suppression automatique **30 jours après le dernier jour** (tâche `pg_cron` quotidienne, comme `purge_org_audit_log`). Au-delà, plus aucun écran n'en a besoin, et un historique d'absences deviendrait un outil de suivi du personnel.
- ❌ Pas de journal d'audit sur cette table : `org_audit_log` garde 365 jours et contournerait la purge.
- **Export** : la personne reçoit ses propres dates dans « Tout exporter » (`src/lib/csv-export.ts`), car elle les a fournies (RGPD art. 20). L'export d'organisation des administrateurs ne les contient pas.
- **Suppression du compte ou départ** : effacement immédiat par cascade (`auth.users` et `organization_members`). `delete-account` n'est pas modifiée.
- **Textes** : `docs/RGPD.md`, `docs/RGPD-REGISTRE.md` (T4) et la politique de confidentialité (durée, contenu de l'export). Axel relit ce dernier texte.

## Base de données

Deux migrations, écrites mais jamais appliquées par ce lot.

### `275` : table, RLS, validation, purge

```sql
CREATE TABLE public.org_absences (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id             uuid NOT NULL,
  user_id            uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  start_day          date NOT NULL,
  end_day            date NOT NULL,
  cover_requested_at timestamptz,           -- NULL : aucune demande en attente
  created_at         timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, user_id)
    REFERENCES public.organization_members (org_id, user_id) ON DELETE CASCADE,
  CHECK (end_day >= start_day AND end_day <= start_day + 366)
);
```

- `date` et non `timestamptz` : `team_tasks.deadline` et `team_projects.due_date` sont déjà des `date`. Aucun fuseau, donc aucun effet du changement d'heure.
- Index `(org_id, end_day)` et `(user_id)`. Trigger `prevent_user_id_change`.
- **RLS**, une policy par action, rien pour `anon` :
  - SELECT : `is_org_member(org_id)` ET (soi, ou `is_org_admin(org_id)`, ou `end_day >= current_date - 1`). La marge d'un jour couvre les fuseaux.
  - INSERT, UPDATE (`USING` et `WITH CHECK`), DELETE : `is_org_member(org_id)` ET (soi, ou `is_org_admin(org_id)`).
  - UPDATE accordé seulement sur `start_day`, `end_day`, `cover_requested_at`.

### RPC `save_org_absence`

`save_org_absence(p_org, p_user, p_start, p_end, p_absence, p_changes jsonb, p_request_cover boolean)` : enregistre l'absence **et** les relais en une transaction.

- 🔴 `SECURITY INVOKER`, comme `create_team_project_with_tasks` : les policies et triggers existants restent les seuls juges (`team_tasks_update`, `enforce_team_task_assign_scope`, `enforce_team_project_edit_scope`). Aucun droit réécrit, donc aucun droit élargi.
- 🔴 Sous RLS, un UPDATE refusé touche 0 ligne sans erreur : la fonction vérifie `ROW_COUNT` et lève `not_allowed`. Tout est alors annulé, absence comprise.
- Réassigner une tâche retire l'absent et ajoute le remplaçant ; les autres assignés restent. Reporter ne change que l'échéance, qui doit être après `p_end`. Projet : `owner_id` seul.
- Élément terminé, supprimé ou réassigné entre-temps : `absence_stale_item`, rien n'est écrit, la fenêtre recharge.
- Absence qui chevauche une autre de la même personne : refusée avec un message clair. 200 changements au plus.
- `REVOKE` pour `PUBLIC` et `anon`, `GRANT EXECUTE` à `authenticated`.

### `276` : prévenir d'un projet confié

Nouveau type `project_assigned` dans la contrainte, et trigger `AFTER UPDATE OF owner_id` sur `team_projects`, sur le modèle de `notify_project_at_risk`. Il vaut aussi hors absence. Le message ne mentionne jamais l'absence.

### Preuves

`supabase/proofs/275.proof.sql` et `276.proof.sql`, acteur par acteur : la personne, un collègue, un administrateur, un membre suspendu, une autre organisation, `anon`. Cas clés : un membre par défaut confie une tâche mais échoue sur un projet, et l'absence n'est alors pas créée. À jouer en préproduction par Axel.

## Règle du remplaçant

Fonction pure `suggestReplacement`, dans `src/modules/org-absences/replacement.ts`.

1. **Écarter** : l'absent, les membres suspendus ou expirés, ceux que l'auteur ne peut pas assigner (`canAssign`), ceux absents le jour de référence, ceux qui ne voient pas le projet (sinon la tâche leur serait invisible).
2. **Jour de référence** : l'échéance ; pour un retard, le premier jour de l'absence.
3. **Même projet d'abord** : responsable, membre du projet (hors lecteur), assigné d'une tâche ouverte. **Sinon même équipe** que l'absent.
4. **Le moins de tâches ouvertes**, en comptant celles déjà attribuées dans cette fenêtre, pour ne pas tout donner à la même personne. Égalité : ordre alphabétique, puis identifiant.

| Cas limite | Résultat |
|---|---|
| Remplaçant absent à cette date | Écarté. Choisi à la main par « Une autre personne » : permis, avec « Absent du ... au ... » affiché. |
| Seul dans l'équipe, aucun candidat | Aucune proposition : la ligne est sur « Laisser ». |
| Tâche partagée avec un collègue présent | Déjà couverte : la ligne est sur « Laisser ». |
| Week-end | « Reporter » va au premier jour ouvré après le retour, selon `org_settings.work_days`. Fin le vendredi 8 janvier : lundi 11. Les jours fériés ne sont pas connus de l'app. |
| Changement d'heure | Calcul sur des clés `AAAA-MM-JJ` avec `addDaysToKey` et `weekdayOfKey` (`src/lib/timezone.ts`), jamais en ajoutant 24 heures. |
| Absence d'un jour | `start_day = end_day`, valide. |
| Dates allongées | Éléments de la nouvelle période **moins** ceux de l'ancienne. Aucun historique à stocker. |
| Tâche ajoutée pendant l'absence | Non proposée après coup : l'avertissement dans le choix d'un responsable suffit. |

## Déroulé et demande aux administrateurs (Décision D4)

- L'absence et les relais s'enregistrent **ensemble** à « Valider ». Fermer la fenêtre avant : rien n'est créé. Sans élément à couvrir, « Ajouter » enregistre directement.
- « Ne rien changer » met toutes les lignes sur « Laisser », puis il faut valider, comme dans la maquette.
- Les lignes que l'auteur ne peut pas réassigner affichent « Demandé aux administrateurs », sans choix. À la validation, ses autres choix s'appliquent et `cover_requested_at` est posé.
- **Recommandation** : ne stocker que cette date, pas la liste des éléments. L'administrateur ouvre la même fenêtre, recalculée au moment où il la lit : elle est à jour, et une seule table suffit. Contrepartie : il revoit aussi les lignes que l'auteur avait choisi de laisser.
- Quand il valide, la demande est close (`cover_requested_at` à `NULL`). Le premier administrateur qui traite la ferme pour tous. Absence supprimée ou purgée : la demande disparaît.

**Raccord avec « À décider »** : une ligne par absence. Ce lot fournit `useAbsenceCoverRequests(orgId)` et `AbsenceCoverDialog`. À poser à l'assemblage :

- `apercu-decisions.ts` : variante `{ kind: 'absence'; absence: OrgAbsence }`, source `coverRequests`, rang dans `KIND_RANK`, `due` = premier jour d'absence ;
- `apercu-decisions.hooks.ts` : lecture du hook, administrateurs seulement ;
- `ApercuDecisionRow.tsx` : branche `absence` avant la lecture de `d.task`, bouton « Choisir un relais ».

## Mode démo

- Même interface de repository, sur `localStorage`, chargée à la demande par `src/lib/demo-repositories.ts`.
- Même refus, même règle « tout ou rien » : tout est validé avant la première écriture.
- L'utilisateur de démo est administrateur : jeu d'exemple avec une absence à venir **et** une demande en attente, pour montrer les deux chemins.
- ⚠️ La démo ne crée aujourd'hui aucune notification quand on assigne une tâche (`team-projects/local.repository.ts`). Le relais y fait comme le reste : le destinataire est un personnage fictif, sa boîte n'est visible par personne.

## Étapes de code

Un commit par étape, sur la branche du lot, dans cet ordre.

| # | Étape | Fichiers |
|---|---|---|
| 1 | Règles pures et tests | `src/modules/org-absences/` : `types.ts`, `cover.ts` (éléments à couvrir), `replacement.ts`, `*.test.ts` |
| 2 | Migrations et preuves, non appliquées | `supabase/migration/275_*.sql`, `276_*.sql`, `supabase/proofs/` |
| 3 | Repositories et hooks, deux modes | `org-absences/` : `repository.ts`, `local.repository.ts`, `supabase.repository.ts`, `hooks.ts`, `index.ts` ; `src/lib/demo-repositories.ts`, `src/lib/repository.factory.ts` |
| 4 | Emploi du temps et saisie | `src/components/organization/absences/`, `MemberAgendaBody.tsx`, `DeepMemberSheet.tsx`, style dans `src/index.css` |
| 5 | Fenêtre du relais | `absences/AbsenceCoverDialog.tsx`, `AbsenceCoverRow.tsx` |
| 6 | « Absent du ... au ... » | `MemberPickList.tsx`, `AssigneesPicker.tsx`, `MemberSelectField.tsx` |
| 7 | Export, RGPD, traductions fr/en/hr | `src/lib/csv-export.ts`, `src/pages/settings/DataTab.tsx`, décisions de `check-erasure-coverage.mjs` et `check-portability-export.mjs`, `docs/`, `src/locales/` (objet `lot9Absences`) |

- Journées grisées : par `dayLaneClass` et `dayCellClass` (`src/lib/fullcalendar-theme.ts`), pas par un événement, car `allDaySlot` est à `false`. Le mot « Absent » reste écrit : jamais la couleur seule.
- Les deux scripts de l'étape 7 exigent une décision écrite par nouvelle table. Ce n'est pas une dérogation : la cascade y est vérifiée.
- ⚠️ `schema.sql`, `rpc-inventory.md` et `database.types.ts` se régénèrent avec Docker ou par une poussée sur `noyau/`. Ce lot ne pousse pas : à faire à l'assemblage.
- 🔴 Ordre de mise en ligne : migrations `275` et `276` en production, **puis** le front.

### À raccorder plus tard, sans y toucher dans ce lot

| Fichier | Ligne à poser |
|---|---|
| `MemberDirectory.tsx` | `canSeeAgenda` vrai aussi pour soi-même |
| `apercu-decisions.ts`, `apercu-decisions.hooks.ts`, `ApercuDecisionRow.tsx` | Variante `absence` (section ci-dessus) |
| `src/modules/organizations/notifications.ts` | `project_assigned` dans `OrgNotificationKind` et `ORG_NOTIFICATION_KINDS` |
| `OrgNotificationsPanel.tsx`, `notifications.helpers.ts` | Icône, libellé et filtre de `project_assigned`. D'ici là, le panneau affiche son libellé de repli. |
| `ProjectEditDialog.tsx` | « Absent du ... au ... » à côté du responsable du projet |

L'e-mail de notification (`supabase/functions/org-digest`) devra aussi connaître `project_assigned` : à voir avec le lot des e-mails.

## Hors périmètre

Motif, solde de congés, validation d'une absence, demi-journées, jours fériés, absences récurrentes, calendrier d'équipe, résultats clés et validations de tâches de la personne absente, effet sur la charge.

## Décision et suite

Réponse d'Axel le 2026-12-22 : **D1 à D5 acceptées** telles que recommandées, **D6 refusée**.

| # | Question | Recommandation |
|---|---|---|
| D1 | Qui voit, qui crée ? | Dates à venir visibles par tous les membres ; création par la personne ou un administrateur. |
| D2 | Ouvrir à chacun l'onglet Agenda de sa propre fiche ? | Oui. Sans cela, seul un administrateur peut vraiment déclarer une absence. |
| D3 | Conservation et export ? | Effacement 30 jours après le retour ; dates incluses dans l'export personnel. |
| D4 | Enregistrer l'absence et les relais ensemble, et ne garder qu'une date de demande ? | Oui aux deux. |
| D5 | Prévenir la personne à qui l'on confie un projet ? | Oui, par un nouveau type de notification, valable partout dans l'app. |
| D6 | Mesure : 30 % visés, retrait sous 10 %, lecture le 2027-04-30 ? | Oui. |

Reste à trancher : ce qui remplace la D6 (rubriques 5 et 6). L'ADR 0013 demande qu'elles soient réglées avant le premier commit de code.
