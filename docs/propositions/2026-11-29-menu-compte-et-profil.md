# Proposition de fonctionnalité · Menu compte (avatar) et page Profil

> Gabarit : [`GABARIT.md`](./GABARIT.md), règle : [ADR 0013](../adr/0013-validation-d-usage-avant-toute-fonctionnalite-longue.md).
> Source des features : plan d'acquisition « Objectif 2K » (hors dépôt), branche 8 « Features »,
> groupes « Aspect social : profils et amis » et « Partage hebdo » ; cadrage P1 du plan SEO.
> Les décisions de la phase 1 sont celles d'Axel, question par question : rien n'est ajouté au-delà.

- **Titre** : Menu compte par l'avatar, page Profil (vitrine, Votre activité, Amis), profil public
- **Auteur** et **date** : Axel avec Claude, 2026-11-29
- **Estimation** : 3 à 4 semaines (affinée en phase 2)
- **Statut** : proposée (phase 1 tranchée)

## Déroulé en six phases

| Phase | Objet | Livrable | Porte de sortie |
|---|---|---|---|
| 1 | Plan : features et idée | Ce document, décisions comprises | Fait |
| 2 | Migrations, UX, manière d'implémenter | Section « Phase 2 » ajoutée ici : schéma, RLS, mode démo, parcours, lots, mesure d'activation chiffrée | Migrations écrites et prouvées en `BEGIN … ROLLBACK`, rien d'appliqué |
| 3 | UI en maquettes | Maquettes rendues dans la conversation, mobile ET bureau, rubrique 3 remplie | Axel choisit une maquette par écran |
| 4 | Implémentation | Code par lots (A à E), une branche, double mode | Chaque lot marche en démo ET en Supabase |
| 5 | Tests | Vitest, `test:rls`, specs e2e ciblées, a11y clavier, test auprès de 5 utilisateurs (rubrique 4) | Tout vert, test utilisateur lu |
| 6 | Production | Migrations appliquées à la main, politique de confidentialité en ligne, `npm run pousser` | `faille.md` § « Ordre de priorité avant déploiement prod » relu ; date de lecture posée |

## Phase 1 · Les features et l'idée

### L'idée

Le bas de la barre de navigation devient l'entrée du **compte** : l'avatar remplace l'icône
Paramètres et ouvre un menu. Derrière, une page **Profil** où chacun décide de ce qu'il montre
(habitudes, OKR, listes, semaine) : à personne, à ses amis, ou au public. Un profil se
**consulte**, rien de plus : pas de fil, pas de réaction, pas de commentaire. Le profil public
indexé et le partage de la semaine ramènent des liens et des visiteurs vers `thecosmo.app`.

### Lot A · Menu compte

- **A1** Bouton du bas de la barre latérale (`Layout.tsx`, `CompanyItems`) : l'icône `Settings`
  devient l'avatar. Sans photo : initiales sur une couleur stable calculée à partir du compte.
  Barre réduite : avatar seul. Barre étendue : avatar suivi du nom.
- **A2** Clic : menu ancré au bouton (`ui/dropdown-menu` : focus piégé, flèches, Échap, retour du
  focus). En-tête : avatar et nom (pas d'e-mail). Quatre entrées :
  1. **Profil** → page Profil, onglet Profil
  2. **Paramètres** → `/settings`
  3. **Votre activité** → page Profil, onglet Votre activité
  4. **Déconnexion** → fenêtre de confirmation « Se déconnecter ? », puis `logout()`
- **A3** Démo : les quatre entrées, Profil et Activité sur données locales ; « Déconnexion »
  devient « Quitter la démo ».
- **A4** Même bouton et même menu dans le mode entreprise (`/entreprise/…`) : le profil reste perso.
- **A5** Pastille de demande d'ami en attente : elle **quitte** l'entrée Tableau de bord et va sur
  l'avatar et sur l'entrée Profil du menu.
- **A6** Mobile : la feuille « Plus » (`MobileMoreSheet`) garde son en-tête avatar, qui ouvre le
  Profil ; elle gagne la ligne « Votre activité ». La déconnexion y passe aussi par la confirmation.
- **A7** Le lot A sort **avec** le reste du profil, pas seul.

### Lot B · Identité et amis

- **B1** Champs : avatar, nom affiché, **pseudo** (`@nom`). Pas de bio, pas de lien externe, pas
  de bannière.
- **B2** Pseudo obligatoire pour tous : 3 à 20 caractères, `a-z`, `0-9`, `_`, unique, modifiable
  librement ; l'ancienne adresse cesse de marcher au changement.
- **B3** Comptes existants : fenêtre « Choisis ton pseudo » à la première ouverture du profil,
  préremplie d'une proposition modifiable.
- **B4** Nom et avatar se modifient sur le profil (mode « Modifier ») ET dans Paramètres : une seule
  donnée, deux écrans.
- **B5** Son propre profil s'ouvre en lecture (ce que voient les autres) avec un bouton « Modifier ».
- **B6** Relation : amitié réciproque seule (demande puis acceptation), pas d'abonnement.
- **B7** Ajout d'un ami : un champ qui accepte l'e-mail OU le `@pseudo`. Pas de lien d'invitation.
- **B8** Retirer un ami suffit à tout couper : il ne voit plus rien. Pas de bouton Bloquer.

### Lot C · Visibilité et vitrine

- **C1** Trois niveaux : **Privé**, **Amis** (tous les amis, pas de choix personne par personne),
  **Public**.
- **C2** Éléments réglables : habitudes, OKR, listes de tâches, stats de la semaine.
- **C3** Le réglage se fait **sur le profil seulement**, en mode « Modifier » : liste des éléments
  avec Privé / Amis / Public sur chaque ligne, plus un interrupteur global « Profil public » (off :
  tout ce qui était Public cesse d'être visible du public).
- **C4** Visibilité d'un élément nouveau : préférence par type réglée une fois en mode « Modifier »
  (ex. « mes nouvelles habitudes sont visibles des amis »), Privé tant que rien n'est réglé.
- **C5** Passer un élément de Public ou Amis à Privé le retire partout, tout de suite.
- **C6** Habitude visible : nom, icône et couleur, série en cours et record, calendrier des coches,
  taux de réussite sur 30 jours.
- **C7** OKR visible : titre, résultats clés détaillés (valeur actuelle et cible), progression
  globale, échéance.
- **C8** Liste visible : nom, tâches et leur état fait, en lecture seule, sans descriptions.
- **C9** Stats de la semaine (7 derniers jours glissants) : tâches terminées, habitudes tenues,
  KR avancés, temps planifié à l'agenda.

### Lot D · Profil public et partage de la semaine

- **D1** Adresse publique : `thecosmo.app/@pseudo`, le profil entier tel que réglé en Public.
  Consultation seule, aucune interaction.
- **D2** Un ami connecté qui ouvre la même adresse voit en plus les éléments réglés en Amis.
- **D3** Visiteur : bandeau discret « Fait avec Cosmo » en pied de page, sans bouton d'inscription.
- **D4** Indexée par défaut. Passer un élément en Public affiche clairement « visible sur Google ».
  ⚠️ Écart assumé au cadrage P1 (qui voulait `noindex` par défaut) : l'avertissement au réglage et
  la politique de confidentialité portent ce choix.
- **D5** Bouton « Signaler » sur le profil public : le signalement arrive dans la console admin,
  Axel masque le profil à la main.
- **D6** « Partager ma semaine » : instantané des 7 derniers jours au moment du clic, image + lien du
  profil public (aperçu OG). Bouton sur l'onglet Profil ET dans le résumé de l'onglet Votre activité.
- **D7** L'image : grille d'habitudes des 7 jours, les 4 stats, avatar et `@pseudo`, logo et
  adresse `thecosmo.app/@pseudo`. Elle ne montre **que** ce qui est réglé en Public.
- **D8** Cibles du partage : X, LinkedIn, Instagram (téléchargement de l'image ou partage natif),
  partage natif du téléphone, copier le lien.
- **D9** Aucune notification « ton rapport est prêt ».

### Lot E · Votre activité (privée)

- **E1** Onglet du profil, visible du seul propriétaire.
- **E2** Événements : tâche terminée, habitude cochée, KR avancé, OKR créé.
- **E3** Historique depuis toujours, reconstitué depuis les données existantes (dates de fin,
  `completions`, `kr_completions`).
- **E4** En haut, résumé de la semaine (et le bouton Partager) ; dessous, chronologie groupée par
  jour (« Aujourd'hui », « Hier », puis dates), chargée au défilement.
- **E5** Filtres : par type (Tâches, Habitudes, OKR) et par période.

### Page Profil : onglets

- **Profil** (ouvert par défaut) : vitrine, stats de la semaine, bouton Partager, bouton Modifier.
- **Votre activité** : lot E.
- **Amis** : liste d'amis et demandes reçues et envoyées, champ d'ajout (e-mail ou `@pseudo`).
- Profil d'un ami : ce qu'il a rendu visible, les tâches partagées entre nous, bouton « Retirer
  l'ami ». On l'ouvre depuis l'onglet Amis, depuis l'avatar d'un collaborateur sur une tâche
  partagée, ou par son adresse `@pseudo`.

### Démo

- Deux ou trois amis fictifs préremplis, avec des éléments visibles, pour que le profil d'un ami
  et l'onglet Amis aient du contenu.

### Retiré par décision d'Axel

- Fil d'activité (amis comme inconnus), bravos, commentaires et leurs notifications.
- Lien d'invitation d'ami, abonnements, blocage.
- Bio, lien externe, bannière ; « motifs » ; notification du dimanche.

### Contraintes posées dès maintenant

- 🔴 Double mode : chaque lot marche en démo (`local.repository.ts`) ET en Supabase.
- 🔴 La RLS est la frontière ; lecture publique par vue ou RPC dédiée, jamais une table ouverte à
  `anon` ; la route `@pseudo` ne doit laisser fuir aucun élément Privé ni Amis.
- 🔴 Politique de confidentialité et registre RGPD mis à jour AVANT la mise en ligne (profil indexé
  par défaut).
- ❌ Aucune gate `isPremium()` : profil et amis restent gratuits.
- ✅ fr et en dans les catalogues ; a11y clavier du menu, des onglets et des réglages.
- ⚠️ « Mentions entreprise dans l'inbox perso » (branche 8) vit dans la branche `inbox-mentions` :
  hors de cette proposition.

### Questions laissées à la phase 2

- Pseudo des NOUVEAUX comptes : même fenêtre à la première ouverture du profil, ou choisi à l'inscription ?
- Chiffres de la mesure d'activation et du critère d'abandon (décision d'Axel : fixés en phase 2).
- Slug de la route Profil dans l'app, et conflit éventuel de `@pseudo` avec les routes existantes
  et les pseudos réservés (`admin`, `blog`…).

## 1. Problème

Le bas de la navigation n'ouvre que les Paramètres : le compte (profil, déconnexion) n'a pas
d'entrée claire sur bureau. Tout ce qu'un utilisateur fait dans Cosmo reste invisible hors de
l'app : rien ne lui permet de montrer sa semaine ou ses habitudes, donc aucune source de visites ni
de liens ne part des utilisateurs eux-mêmes, alors que le SEO bute sur l'absence de domaines
référents.

## 2. Preuve d'usage

Aucune demande utilisateur relevée à ce jour pour un profil. Ce qui existe : le partage de tâches
entre amis (module `friends`), dont l'usage réel est à mesurer en phase 2 (nombre de comptes ayant
au moins un ami, en lecture seule). La motivation est l'acquisition, pas une demande : cette
rubrique reste à étayer, et le test de la rubrique 4 tranche.

## 3. Maquette

## 4. Test auprès de N utilisateurs

## 5. Mesure d'activation

- **Action clé** : régler au moins un élément en Amis ou Public, ou partager sa semaine
- **Part visée** :
- **Comment c'est mesuré** : comptage en base des réglages de visibilité et des partages (ADR 0007, aucun script tiers)
- **Date de lecture** :

## 6. Critère d'abandon

- **Seuil** :
- **Ce que le retrait emporte** : routes Profil et `@pseudo`, colonnes et tables de visibilité, vue ou RPC publique, traductions, gardes, cette section des docs ; le menu compte reste
- **Qui décide** : Axel

## Décision et suite
