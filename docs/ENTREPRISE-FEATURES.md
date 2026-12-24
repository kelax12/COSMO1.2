# Mode entreprise : fonctionnalités

**Quand lire** : avant de présenter le mode entreprise ou de répondre à une question commerciale. **Fait foi** : le code (`src/pages/organization/`, `src/modules/organizations/`) ; en cas de contradiction, le code a raison.

## Démarrer

- Créer une organisation en quelques clics, gratuite jusqu'à 5 membres, sans carte bancaire.
- Démo entreprise complète, ouverte sans inscription (organisation fictive « Nova Studio »).
- Guide entreprise toujours disponible (bouton flottant) : catalogue d'actions (créer un projet, modifier un rôle…), avec un curseur qui fait la démonstration à l'écran.
- Application en français, en anglais et en croate, sur ordinateur et sur mobile.
- Une seule barre de navigation à gauche et un bouton « Créer ».

## Membres et invitations

- Chacun rejoint avec son compte COSMO existant, sans en créer un nouveau. Son espace personnel reste séparé.
- Quatre façons d'inviter : par e-mail, par code, par lien d'invitation, ou parmi ses contacts COSMO.
- Demandes d'adhésion à valider par un admin.
- Accès à durée limitée (par exemple un prestataire pour 30 jours), qui s'arrête tout seul.
- Annuaire des membres : recherche, filtres, actions groupées, export CSV.
- Fiche membre : profil, travail en cours, contribution, agenda (selon les droits).
- Assistant de départ : transmet les tâches, les responsabilités et les résultats clés de la personne qui s'en va, pour que rien ne reste orphelin.
- Suspension d'un accès sans retirer la personne.
- Transfert de propriété de l'organisation.

## Équipes

- Autant d'équipes que nécessaire. Une personne peut faire partie de plusieurs équipes.
- Une page par équipe : responsable, couleur, description, projets, résultats clés, charge de chaque membre.
- Charge de travail par membre (tâches ouvertes, retards), avec réassignation par glisser-déposer.
- Événements d'équipe : une réunion planifiée arrive dans l'agenda de chaque membre, avec recherche d'un créneau libre pour tous.
- Cloisonnement : deux équipes ne voient pas le travail l'une de l'autre, et cette règle est appliquée par la base de données.
- Supprimer une équipe oblige à transférer ses projets et ses OKR : rien ne devient visible par toute l'entreprise par accident.

## Rôles et permissions

- Deux niveaux : administrateur (tous les droits) et membre.
- 14 droits réglables : créer, modifier ou supprimer des projets ; créer des tâches, modifier ou supprimer celles des autres ; créer ou supprimer des OKR ; créer des équipes ; gérer les catégories ; inviter ; gérer les rôles ; voir les rapports de l'organisation et de toutes les équipes.
- Choix de qui on peut assigner : soi seul ou tout le monde.
- Droits par défaut d'un membre réglables par l'admin (matrice des permissions).
- Ajustement droit par droit, membre par membre.
- Rôles personnalisés : un ensemble de droits avec un nom (par exemple « Chef de projet »), attribuable à plusieurs personnes, éventuellement pour une durée limitée (expiration automatique et notifiée).
- Rôle attribué d'office aux nouveaux arrivants.
- Rôles par projet : responsable, contributeur, lecteur.
- Un admin ne peut pas se retirer ses propres droits par erreur.

## Projets

- Trois vues : liste, planning (frise, avec les tâches qui retardent la fin) et portefeuille (santé, retards, prochaine échéance, date de fin, responsable et avancement de tous les projets).
- Audience au choix : une équipe ou toute l'entreprise. Un changement d'audience est confirmé à l'écran avec le nom de la nouvelle audience.
- Membres d'un projet et rôles par projet.
- Dépendances entre projets : un projet peut en attendre un autre.
- Santé d'un projet : dans les temps, à risque, en difficulté.
- Conversation de projet : un fil par projet.
- Suivre un projet pour en recevoir les nouvelles.
- Archivage (réversible).
- Catégories d'entreprise hiérarchiques (sous-catégories).

## Tâches

- Toutes les tâches d'équipe de son périmètre au même endroit, rangées par échéance, retards en tête ; vue Liste ou Tableau (une colonne par statut ou par personne).
- Filtres Toutes, Mes tâches et En retard, puis par personne et par équipe.
- Santé d'une tâche : dans les temps, à risque, en difficulté.
- Cinq statuts : à faire, en cours, en relecture, bloquée, terminée.
- Validation : une tâche en relecture est validée ou renvoyée d'un clic, avec un validateur désigné.
- Plusieurs assignés par tâche, sous-tâches assignées chacune à quelqu'un.
- Dépendances entre tâches et calcul du chemin critique.
- Commentaires avec mentions, notifiées tant qu'elles n'ont pas été lues.
- Historique complet des modifications d'une tâche.
- Actions groupées : assigner, déplacer, changer le statut ou terminer plusieurs tâches à la fois.
- Préréglages de filtre (en retard, cette semaine, bloquées), filtres mémorisés, filtre partageable par lien.
- Listes d'équipe partagées.
- Corbeille de 30 jours : une tâche supprimée se restaure.
- Une tâche assignée apparaît aussi dans le COSMO personnel de la personne.

## Objectifs (OKR)

- Objectif d'organisation décliné en OKR d'équipe, puis en résultats clés chiffrés.
- Contributeurs d'un résultat clé et points d'avancement (check-ins).
- Liaison entre un résultat clé et des projets.
- OKR confidentiels, visibles seulement par leur audience.
- Un résultat clé d'entreprise qu'on porte apparaît aussi dans ses OKR personnels.
- Filtres et vue d'exécution des OKR.

## Pilotage et statistiques

- Aperçu : en tête, « À décider » (tâches à valider ou à refuser, mentions, demandes d'adhésion), traité sans quitter l'écran ; en dessous, des widgets que chacun dispose à sa façon (mes tâches, projets, échéances, activité de l'équipe…).
- Page d'équipe : tâches ouvertes, retards et charge de chaque membre.
- Rapports d'activité calculés chaque nuit : tâches terminées, projets et OKR qui ont avancé, événements tenus, détail par personne, et ce qui bloque (tâches bloquées ou en attente de validation, avec leur ancienneté). Par jour, semaine, mois ou période libre. Exportables en PDF.
- Fil d'activité de l'équipe.
- Recherche globale (Ctrl K) : projets, tâches, objectifs, personnes, en ne montrant que ce que l'on a le droit de voir.

## Notifications

- Boîte de réception et cloche de notifications.
- Réglage type par type : dans l'application ou par e-mail.
- Résumé quotidien par e-mail de ce qui n'a pas été lu, à activer (éteint par défaut).

## Exports et import

- Export CSV des tâches, de l'annuaire des membres et du journal d'audit.
- Import de tâches depuis Paramètres.

## Sécurité et gouvernance

- Règles d'accès appliquées dans la base de données : une requête modifiée à la main ne permet pas de les contourner.
- Vie privée : les tâches, habitudes et événements de l'espace personnel d'un membre restent privés. L'agenda personnel apparaît seulement « Occupé », sans contenu, et personne ne peut y poser un événement. Les événements posés depuis l'espace entreprise sont visibles des administrateurs.
- Journal d'audit : chaque action de gouvernance (membres, équipes, projets, droits) est enregistrée et conservée un an, consultable et exportable par les admins.
- Domaines vérifiés (par DNS), avec la possibilité de refuser les invitations vers une autre adresse (le code d'accès reste ouvert, sur validation).
- Données non revendues, suppression de compte réelle, hébergement chez Supabase, conformité RGPD documentée.
- Suppression de l'organisation et départs gérés en libre-service, sans passer par le support.

## Réglages de l'entreprise

- Profil de l'organisation (nom, informations).
- Langue et fuseau horaire des e-mails, semaine de travail, valeurs par défaut.
- Invitations et zone de danger (suppression de l'organisation) regroupées dans Paramètres.

## Tarifs et facturation

Fait foi : `ENTERPRISE_PRICING_TIERS` dans `src/modules/billing/premium-config.ts` (`npm run check:stripe-prices`). Prix TTC par mois, par organisation (et non par personne) :

| Membres | Prix mensuel |
|---|---|
| Jusqu'à 5 | Gratuit |
| 6 à 10 | 70 € |
| 11 à 20 | 150 € |
| 21 à 50 | 350 € |
| 51 à 100 | 700 € |
| Plus de 100 | 1 000 € |

- Paiement annuel : 25 % de remise.
- Toutes les fonctionnalités sont incluses dans tous les paliers, y compris le gratuit.
- Paiement par Stripe, factures et historique dans l'application, contact de facturation modifiable.
- Changement de palier en libre-service depuis le portail Stripe : une montée est facturée tout de suite au prorata du temps restant, une descente s'applique immédiatement et crédite le compte.
- Au palier plein, on ne peut plus inviter tant que le palier n'est pas relevé.
- Si l'on redescend à un palier plus petit que l'effectif (ou si l'abonnement tombe), aucun membre n'est retiré et rien n'est perdu, mais l'espace entreprise est **en pause** : tâches, projets, OKR et équipes sont fermés tant qu'il y a des membres en trop. Les administrateurs gardent Membres et Paramètres pour en retirer, le propriétaire peut remonter de palier.
- Droit de rétractation de 14 jours. Résiliation à tout moment, sans remboursement de la période en cours.

## À ne pas promettre

- ❌ SSO, SAML et SCIM n'existent pas.
- ❌ Il n'y a plus de grade « manager » : tout passe par les rôles personnalisés ; encadrer quelqu'un ne donne aucun droit sur son travail.
- ❌ L'organigramme est masqué : ne pas le présenter. La page « Pour les équipes » (`src/content/use-cases.mjs`) en parle encore : à réécrire.
- ❌ Masqués, donc non disponibles : automatisations, Slack et webhooks, duplication de projet, modèles de projet, statuts personnalisés, section Statistiques et sa revue hebdomadaire.
- ❌ Pas d'assistant de démarrage ni de double authentification pour les comptes clients.
- ✅ La garde `landing-promises.guard.test.ts` refuse ces promesses dans le parcours entreprise (portes : `landing-promises.gates.ts`).
