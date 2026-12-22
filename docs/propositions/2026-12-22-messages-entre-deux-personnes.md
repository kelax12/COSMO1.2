# Proposition de fonctionnalité · Messages de personne à personne (mode entreprise)

> Gabarit : [`GABARIT.md`](./GABARIT.md), règles : [ADR 0013](../adr/0013-validation-d-usage-avant-toute-fonctionnalite-longue.md), [ADR 0020](../adr/0020-definition-of-done-et-gel-fonctionnel.md).
> ❌ Aucun code ni migration avant la fin du lot 9 et le résultat du test (§ 4). Les décisions sont listées en fin de fichier.

- **Titre** : messages entre deux membres d'une organisation, avec tâche liée et fichier
- **Auteur** et **date** : Axel avec Claude, 2026-12-22
- **Estimation** : 8 jours, à la louche, preuve SQL et contrôle des écrans compris, pièce jointe non comprise
- **Statut** : proposée (décisions D1 à D8 acceptées par Axel le 2026-12-22 ; test à cinq personnes à faire avant tout code)

## 1. Problème

Dans COSMO, on ne peut parler qu'autour d'un objet : les commentaires d'une tâche (`team_task_comments`) et le chat d'un projet (`team_project_messages`), lus par toutes les personnes qui voient cette tâche ou ce projet. Pour une question à une seule personne, il faut sortir de l'app et y recopier le nom de la tâche.

## 2. Preuve d'usage

- **Ce qui existe** : une décision d'Axel, après l'audit du mode entreprise. Rien d'autre.
- **Ce qui manque** : aucune demande d'utilisateur, aucun abandon observé, aucun chiffre. L'usage des commentaires et du chat de projet n'a pas été mesuré pour cette proposition.
- **Risque** : les équipes ont souvent déjà une messagerie, et une messagerie à moitié adoptée fait manquer des messages. Compter d'abord les organisations qui utilisent le chat de projet donnerait un premier signal, sans rien construire.

## 3. Maquette

Validée par Axel dans la conversation. À gauche, « Messages », un bouton pour écrire et la liste des conversations (dernier message, point bleu si non lu). À droite, le nom, « Voir sa fiche », les bulles, une carte de tâche (nom, état, échéance), un fichier, et le champ « Écrire à Sophie ».

Elle ne montre pas : le mobile (liste, puis conversation en plein écran), la phrase de confidentialité, une conversation vide, une tâche inaccessible, un message supprimé, un ancien membre, la sourdine. Ces écrans seront montrés pendant le code.

## 4. Test auprès de N utilisateurs

- **N** : 0. Aucun test n'a eu lieu : au sens de l'ADR 0013, la fonctionnalité est proposée, pas validée.
- **Tâche prévue** : « Demandez à un collègue où en est cette tâche, sans que l'équipe le lise. »
- **Suite** : cinq personnes, sur une maquette cliquable puisque rien n'est codé (**Décision D8**). Résultat à écrire ici avant le premier commit de code.

## 5. Mesure d'activation

- **Action clé** : une conversation où les deux personnes ont écrit, dans la même semaine.
- **Part visée** : 30 % des organisations actives d'au moins 3 membres. Seuil choisi, pas déduit d'un chiffre.
- **Comment** : comptage SQL agrégé, sans lire un seul texte ni nommer personne.
- **Date de lecture** : 2027-04-30, si la mise en ligne a lieu avant fin février.

## 6. Critère d'abandon

- **Seuil** : sous 10 % à la date de lecture, la fonctionnalité est retirée.
- **Ce que le retrait emporte** : `src/modules/org-messages/`, `src/components/organization/messages/`, les deux tables, leurs fonctions et la purge (nouvelle migration), la section ajoutée à `get_my_org_inbox`, les clés `lot11Messages`, l'export et les lignes RGPD.
- **Qui décide** : Axel.

## Confidentialité (Décision D1)

**Recommandation : seules les deux personnes lisent. L'administrateur et le propriétaire de l'organisation sont exclus, sans exception ni réglage.** Un droit de lecture, même rare, suffirait à rendre l'outil inutilisable pour une question délicate.

Ce qui le garantit en base :

- La policy SELECT ne connaît que l'expéditeur et le destinataire. Aucune branche `is_org_admin`, contrairement à beaucoup de tables du mode entreprise.
- Aucune écriture directe : ni policy ni `GRANT` d'INSERT, UPDATE ou DELETE. Tout passe par deux fonctions.
- 🔴 Une fonction `SECURITY DEFINER` contourne la RLS. Un test lit donc `supabase/schema.sql` et échoue si une fonction hors d'une liste fermée cite la table : c'est ce qui protège dans la durée.
- Aucun trigger d'audit, aucun rapport, webhook, e-mail ni export d'organisation ne lit ces tables. L'administrateur ne voit pas non plus qui écrit à qui.

**Ce que cela ne garantit pas** : le texte est lisible par qui exploite la base, et figure dans les sauvegardes, chiffrées. Il n'y a pas de chiffrement de bout en bout. Une entreprise qui contrôle l'adresse e-mail d'un salarié peut aussi réinitialiser son mot de passe.

**Ce que dit l'interface**, sous le champ d'une conversation vide et derrière une icône ensuite :

> Seules vous deux pouvez lire cette conversation dans COSMO. Les administrateurs de votre organisation n'y ont pas accès. Les messages ne sont pas chiffrés de bout en bout : COSMO, qui les héberge, pourrait techniquement y accéder.

❌ Jamais « privé », « confidentiel » ni « chiffré » seuls. Si un employeur demande des messages à COSMO, la réponse relève du droit : à faire relire avant la mise en ligne, sans rien promettre d'ici là.

## Conservation, export, suppression

### Durée (Décision D2)

**Recommandation : effacement automatique 12 mois après l'envoi**, message par message, par une tâche `pg_cron` quotidienne comme `purge_org_audit_log`. Assez pour retrouver une réponse d'un projet annuel. Une information durable va dans la tâche ou le projet. Les sauvegardes gardent une copie chiffrée 30 jours de plus (`docs/DEPLOYMENT.md` § 7).

L'auteur peut supprimer son message à tout moment : le texte et le lien vers la tâche sont effacés pour les deux, « Message supprimé » reste. Pas de modification en première version.

### Export et suppression du compte (Décision D3)

- **Export** : « Tout exporter » contient les messages que la personne a **écrits** (date, organisation, destinataire, texte). Les messages reçus sont les données d'un autre : une demande d'accès les concernant se traite à la main. L'export passe par une fonction bornée à `auth.uid()`, et marche aussi après un départ.
- **Suppression du compte** : la conversation entière disparaît, **pour les deux**, par cascade depuis `auth.users`. Garder la moitié restante laisserait des réponses qui citent la personne effacée. Contrepartie : l'autre perd aussi ses propres messages, sans être prévenu.
- `delete-account` n'est pas modifiée. ⚠️ `check:erasure` ne regarde que les colonnes `user_id` : il ne verra pas `sender_id` ni `recipient_id`. La preuve SQL doit donc tester cette cascade.

### Départ et suppression de l'organisation (Décision D4)

| Cas | Celui qui part | Celui qui reste |
|---|---|---|
| Retiré, parti de lui-même, suspendu ou accès expiré | Ne lit plus rien, tout de suite | Garde la conversation en lecture seule jusqu'aux 12 mois |
| Revient | Retrouve ce qui n'est pas purgé | Peut de nouveau écrire |
| Organisation supprimée | Tout est effacé par cascade | Tout est effacé par cascade |

Aucune clé étrangère vers `organization_members` : sinon un administrateur effacerait une conversation en retirant quelqu'un. Après un départ, la policy de `profiles` (`shares_org_with`) peut cacher le nom : l'écran affiche alors « Ancien membre ».

## Base de données

Le lot 10 prend `285` à `287`. Celui-ci prend **288** et **289**, puis **290** pour la pièce jointe. À revérifier sur le ledger. Écrites, jamais appliquées par ce lot.

### `288` : tables, RLS, fonctions, purge

```sql
CREATE TABLE public.org_direct_messages (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  sender_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body         text CHECK (char_length(body) BETWEEN 1 AND 2000),  -- NULL : supprimé
  task_id      uuid REFERENCES public.team_tasks(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz,
  CHECK (sender_id <> recipient_id),
  CHECK ((body IS NULL) = (deleted_at IS NOT NULL))
);

CREATE POLICY org_direct_messages_select ON public.org_direct_messages
  FOR SELECT TO authenticated USING (
    (select auth.uid()) IN (sender_id, recipient_id)
    AND org_id IN (
      SELECT m.org_id FROM public.organization_members m
       WHERE m.user_id = (select auth.uid())
         AND m.suspended_at IS NULL
         AND (m.access_expires_at IS NULL OR m.access_expires_at > now())
    )
  );
```

- La sous-requête reprend les conditions de `is_org_member` sans argument pris dans la ligne (règle 21 de [`SECURITY.md`](../SECURITY.md)).
- Index `(org_id, sender_id, recipient_id, created_at)`, `(org_id, recipient_id, sender_id, created_at)`, et sur `created_at` pour la purge.
- **`org_direct_message_reads`** : `(org_id, user_id, peer_id, last_read_at, muted)`, une ligne par personne et conversation, visible d'elle seule, trigger `prevent_user_id_change`. Table à part : l'autre ne sait pas quand il a été lu. Aucun « vu » affiché.

| Fonction | Rôle |
|---|---|
| `send_org_direct_message(p_org, p_to, p_body, p_task)` | `DEFINER`, car `consume_rate_limit` n'est pas ouverte aux clients. Expéditeur = `auth.uid()`. Vérifie : les deux sont membres actifs, limite d'envoi, tâche de la même organisation et lisible par l'expéditeur (`can_access_team_task`). |
| `delete_org_direct_message(p_id)` | `DEFINER`, auteur seul. Vide la ligne, ne la supprime pas. |
| `list_org_conversations(p_org)`, `get_org_conversation(p_org, p_peer, p_before)` | `INVOKER` : la RLS reste seul juge. Pages de 50. |
| `export_my_direct_messages()` | `DEFINER`, seulement `sender_id = auth.uid()`. |
| `purge_org_direct_messages()` | `DEFINER`, exécutée par `pg_cron` seul. |

Un destinataire inexistant, parti ou d'une autre organisation donne la même erreur : pas d'oracle. `REVOKE` pour `PUBLIC` et `anon` partout.

### `289` : temps réel et non lus

- `org_direct_messages` rejoint la publication `supabase_realtime`.
- `get_my_org_inbox()` reçoit une section `unread_conversations` (par organisation, un nombre). 🔴 Repartir du corps lu au catalogue le jour même : une autre migration peut avoir réécrit cette fonction.

### Preuves

`supabase/proofs/288.proof.sql` et `289.proof.sql`, acteur par acteur : expéditeur, destinataire, collègue, **administrateur**, **propriétaire**, membre suspendu, membre parti, autre organisation, `anon`. Plus la cascade du compte et de l'organisation. À jouer en préproduction par Axel.

## Tâche liée (Décision D5)

- Le message ne garde que l'identifiant. ❌ Jamais le titre copié : il survivrait à un changement de droits ou de nom.
- L'écran lit le nom, l'état et l'échéance par `useTeamTaskSlice(orgId, { ids })`, donc sous la RLS **de celui qui regarde**.
- Tâche illisible ou à la corbeille : « Tâche à laquelle vous n'avez pas accès », même texte dans les deux cas. Tâche effacée définitivement : la carte disparaît.
- Lier une tâche ne donne aucun droit dessus. L'envoi réussit sans dire à l'expéditeur que l'autre ne la voit pas.
- Limite : rien n'empêche de taper un titre dans le texte.

## Fichier joint (dépend du lot 10)

Stockage, taille, types refusés et quota appartiennent à la proposition du lot 10 (branche `ent-b/l10-fichiers`), qui attend l'accord d'Axel. Elle prévoit une seule table, `team_attachments`, à laquelle ce lot ajoute un parent. **Les messages partent sans pièce, le trombone arrive en dernière étape** : un lien dès que `285` est en ligne, un fichier seulement si le lot 10 construit les fichiers.

Migration `290` :

1. colonne `message_id`, en cascade avec le message, et un troisième parent possible ;
2. voir : les deux personnes, sous la RLS du message. Ajouter : l'expéditeur seul. Jamais l'administrateur ni un responsable, même s'ils peuvent retirer une pièce de tâche ;
3. 🔴 supprimer un message est un UPDATE : la cascade ne part pas. `delete_org_direct_message` doit effacer elle-même la ligne de la pièce ;
4. compte supprimé, purge des 12 mois ou organisation supprimée : la cascade emporte la ligne, donc la pièce disparaît pour les deux. C'est la réponse à la question laissée ouverte par le lot 10.

Dans tous les cas, le fichier lui-même s'efface au nettoyage nocturne du lot 10, sous 48 heures. Il compte dans les 100 Mo de l'organisation : l'administrateur voit le total, jamais le détail.

## Temps réel et non lus (Décision D6)

- ✅ Le canal `org-inbox:<uid>` de `useOrgInboxRealtime`, déjà monté une fois dans `App.tsx`, reçoit deux écoutes de plus : INSERT et UPDATE, filtre `recipient_id=eq.<uid>`. Ni nouveau canal, ni WebSocket, ni sondage.
- 🔴 Pas d'écoute DELETE. Selon la documentation Supabase, la RLS ne s'applique pas aux DELETE et ils ne se filtrent pas : tout abonné reçoit la clé primaire. D'où une clé `uuid` opaque, une suppression faite par UPDATE, et `org_direct_message_reads`, dont la clé dit qui parle à qui, **jamais publiée**.
- À chaque événement : relire la conversation et `orgKeys.inbox()`. Sans WebSocket, relecture au retour sur l'onglet, comme aujourd'hui.
- Offre gratuite de Supabase : 200 connexions simultanées et 100 messages par seconde. Ce lot n'ajoute aucune connexion.
- **Non lus** : un compteur de **conversations** sur l'entrée « Messages » et dans le total du mode entreprise. Il baisse à l'ouverture de la conversation.
- **Pas de ligne dans la cloche** : `org_notifications` est lue à 50 lignes par organisation, des messages en chasseraient les tâches.
- **Pas d'e-mail** en première version. Contrepartie : qui n'ouvre pas COSMO ne sait pas qu'on lui a écrit.

## Abus et limite d'envoi (Décision D7)

- **Qui peut écrire à qui** : tout membre actif à tout membre actif de la même organisation. Pas de groupe, pas d'externe.
- **Limite** : 30 messages par minute et 500 par jour et par personne, par `consume_rate_limit`. Au-delà : « Vous envoyez trop de messages. Réessayez dans une minute. » ou « demain ».
- **Sourdine** : la conversation ne compte plus dans les non lus. L'autre ne le sait pas.
- **Harcèlement** : pas de bouton « Signaler à l'administrateur », qui lui ouvrirait un contenu. La personne montre elle-même ce qu'elle veut, l'administrateur peut suspendre l'auteur. Un contenu illicite suit la procédure des CGU, qui cite aujourd'hui tâches et commentaires : y ajouter les messages.
- Texte affiché brut, jamais en HTML.

## Mode démo

- Même interface de repository, sur `localStorage` (clé `cosmo_org_messages`, balayée par `clearDemoStorage`), chargée à la demande.
- Mêmes refus : texte vide ou trop long, destinataire inactif, message d'un autre, limite d'envoi.
- Exemple : les trois conversations de la maquette, dont une non lue, une tâche liée et une tâche inaccessible. Les personnages ne répondent pas, et un message envoyé reste sans réponse : pas de fausse activité.

## Étapes de code

Un commit par étape, dans cet ordre.

| # | Étape | Fichiers |
|---|---|---|
| 1 | Migrations et preuves, non appliquées ; test de la liste fermée | `supabase/migration/288_*.sql`, `289_*.sql`, `supabase/proofs/`, `src/org-messages-privacy.guard.test.ts` |
| 2 | Repositories et hooks, deux modes | `src/modules/org-messages/` (`types.ts`, `repository.ts`, `local.repository.ts`, `supabase.repository.ts`, `hooks.ts`, `index.ts`), `src/lib/demo-repositories.ts`, `src/lib/repository.factory.ts` |
| 3 | Écran, bureau et mobile | `src/components/organization/messages/` : page, liste, conversation, champ, carte de tâche ; personnes par `MemberPickList` |
| 4 | Temps réel et non lus | `useOrgInboxRealtime.ts`, `inbox.ts`, `repository.ts`, `supabase.repository.ts` et `local.repository.ts` de `src/modules/organizations/`, `src/lib/hooks/use-org-notifications.ts` |
| 5 | Export, RGPD, CGU, traductions fr/en/hr | `src/lib/csv-export.ts`, `src/pages/settings/DataTab.tsx`, décisions de `check-erasure-coverage.mjs` et `check-portability-export.mjs`, `docs/RGPD.md`, `docs/RGPD-REGISTRE.md` (T4), `legalPrivacy.json`, `legalTerms.json`, `src/locales/` (objet `lot11Messages`) |
| 6 | Pièce jointe, après le lot 10 | `supabase/migration/290_*.sql` et sa preuve, `src/modules/team-attachments/`, `supabase/functions/team-files/` (parent `message`), le champ et la bulle de `messages/` |

- Axel relit les textes légaux et la phrase de confidentialité.
- `schema.sql`, `rpc-inventory.md` et `database.types.ts` se régénèrent avec Docker ou par une poussée sur `noyau/` : à l'assemblage. Le test de l'étape 1 n'est probant qu'après.
- 🔴 Ordre de mise en ligne : `288` et `289` en production, **puis** le front.

### À raccorder à l'assemblage, sans y toucher dans ce lot

| Fichier | Ligne à poser |
|---|---|
| `org-sections.ts` | `{ id: 'messages', labelKey: 'tabs.messages', Icon: MessageCircle }`, entre `teams` et `reports` |
| `OrganizationPage.tsx` | Rendu de la section `messages`, chargé à la demande |
| `OrgSideNav.tsx`, `OrgSectionSwitcher.tsx` | Compteur de conversations non lues à côté de l'entrée |
| `MemberDirectory.tsx`, `TeamPage.tsx` | Action « Écrire », vers `/entreprise/messages?with=<id>` |

Hors de la liste des fichiers interdits, mais modifiés par d'autres lots, donc à fusionner avec soin : `deep-link.helpers.ts` (segment `messages`) et `App.tsx`, qui n'a rien à changer.

## Hors périmètre

Groupes, externes, modification d'un message, réactions, réponses citées, « vu », « en train d'écrire », présence, recherche dans les messages, appels, e-mails, notifications du navigateur, messages dans le monde perso.

## Décision et suite

Réponse d'Axel le 2026-12-22 : **D1 à D8 acceptées** telles que recommandées.

Ce n'est pas encore un go pour coder. Il reste : la fin du lot 9, déjà « en cours » (ADR 0020), et le test à cinq personnes gardé par D8. Migrations et mise en ligne sont des accords séparés.

| # | Question | Recommandation |
|---|---|---|
| D1 | Lecture par les deux personnes seules, administrateur et propriétaire exclus, et phrase affichée telle quelle ? | Oui, sans exception ni réglage. |
| D2 | Durée de conservation ? | 12 mois après l'envoi, effacement automatique. |
| D3 | Export et suppression du compte ? | Export des messages écrits par la personne ; compte supprimé, conversation effacée pour les deux. |
| D4 | Départ d'un membre ? | Il ne lit plus rien ; l'autre garde la conversation en lecture seule jusqu'aux 12 mois. |
| D5 | Tâche liée que l'autre ne peut pas voir ? | Envoi permis, titre jamais montré, aucun droit donné. |
| D6 | Prévenir comment ? | Compteur de conversations non lues, ni cloche ni e-mail. |
| D7 | Abus ? | 30 messages par minute, 500 par jour, sourdine, pas de signalement à l'administrateur. |
| D8 | Test à cinq personnes, mesure et seuil de retrait ? | Les garder : aucune preuve d'usage n'existe. |
