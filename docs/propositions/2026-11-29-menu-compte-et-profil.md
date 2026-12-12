# Proposition de fonctionnalité · Menu compte (avatar) et page Profil

> Gabarit : [`GABARIT.md`](./GABARIT.md), règle : [ADR 0013](../adr/0013-validation-d-usage-avant-toute-fonctionnalite-longue.md).
> Source des features : plan d'acquisition « Objectif 2K » (hors dépôt), branche 8 « Features ».
> Toutes les décisions sont celles d'Axel, question par question : rien n'est ajouté au-delà.
> 🔴 Tout le code de ce chantier vit sur la branche `feat/profil-social`, jamais sur `main` avant la phase 6.

- **Titre** : Menu compte par l'avatar, page Profil (vitrine, Votre activité, Amis), profil `@pseudo`
- **Auteur** et **date** : Axel avec Claude, 2026-11-29 (phase 1), 2026-12-06 (phases 2 et 3)
- **Estimation** : 3 semaines (phase 4), d'après le découpage en lots de la phase 2
- **Statut** : proposée (phases 1 à 3 faites)

## Déroulé en six phases

| Phase | Objet | Livrable | État |
|---|---|---|---|
| 1 | Plan : features et idée | Section « Phase 1 » | Fait |
| 2 | Migrations, UX, manière d'implémenter | Section « Phase 2 », `supabase/migration-differee/269_profil_social.sql`, `supabase/proofs/269.proof.sql` | Fait : rien d'appliqué, preuve verte en local (PGlite), à rejouer en préprod |
| 3 | UI en maquettes | Maquettes 380 à 412 rendues dans la conversation, rubrique 3 remplie | Fait |
| 4 | Implémentation | Lots 1 à 7 ci-dessous, sur `feat/profil-social`, double mode | À faire |
| 5 | Tests | Preuve 269 en préprod, Vitest, specs e2e ciblées, a11y clavier, test 5 utilisateurs | À faire |
| 6 | Production | Migration appliquée à la main, politique de confidentialité en ligne, `npm run pousser` | À faire, sur feu vert d'Axel |

## Phase 1 · Les features et l'idée

### L'idée

Le bas de la barre de navigation devient l'entrée du **compte** : l'avatar remplace l'icône
Paramètres et ouvre un menu. Derrière, une page **Profil** où chacun décide de ce qu'il montre
(temps travaillé, habitudes, OKR, tâches faites, stats de la semaine) : à personne, à ses amis,
ou au public. Un profil se
**consulte**, rien de plus : pas de fil, pas de réaction, pas de commentaire, pas de partage.

### Menu compte

- Bouton du bas de la barre latérale (`Layout.tsx`, `CompanyItems`) : l'avatar remplace l'icône
  `Settings`. Sans photo : initiales sur une couleur stable calculée à partir du compte. Barre
  réduite : avatar seul ; barre étendue : avatar et nom.
- Menu ancré au bouton : en-tête avatar et nom (pas d'e-mail), puis **Profil**, **Boîte de
  réception**, **Paramètres**, **Votre activité** (onglet du profil), **Statistiques**,
  **Déconnexion** avec confirmation.
- « Boîte de réception » : le menu se ferme et la **même bulle** que celle de l'Aperçu s'ouvre,
  ancrée à l'avatar, depuis n'importe quelle page. Le bouton de l'Aperçu reste. L'entrée porte le
  nombre d'éléments en attente. Pas d'entrée « Amis » (onglet du profil).
- ❌ Jamais d'icône devant le texte, ni dans le menu ni dans la feuille « Plus » mobile.
- Démo : les mêmes entrées ; « Déconnexion » devient « Quitter la démo ».
- Même bouton et même menu en mode entreprise.
- Pastilles : l'avatar compte **toute la boîte** (demandes d'ami, tâches et listes partagées,
  invitations et demandes d'organisation, avis de retrait, mentions) ; l'entrée Profil garde le
  nombre de demandes d'ami ; l'entrée Tableau de bord perd la sienne.
- Mobile : la feuille « Plus » garde son en-tête avatar, qui ouvre le Profil, gagne « Boîte de
  réception » (après Profil, avec le nombre, ouverte en plein écran comme aujourd'hui) et « Votre
  activité », perd ses icônes ; déconnexion avec la même confirmation.
- Le menu sort avec le reste du profil, pas seul.

### Identité et amis

- Champs : avatar, nom affiché, **pseudo** (`@nom`). Pas de bio, de lien externe ni de bannière.
- Pseudo obligatoire pour tous (comptes perso et entreprise) : 3 à 20 caractères `a-z`, `0-9`,
  `_`, unique, modifiable librement ; l'ancien est libre tout de suite, l'ancienne adresse meurt.
- Pseudos refusés : mots des routes et de la marque, et une liste d'insultes fr/en.
- Nouveau compte : pseudo dérivé du nom, sans fenêtre (`Élodie Martin` → `@elodie_martin`,
  `@elodie_martin2` si pris) ; sans nom : `@user_` + 5 chiffres, jamais le début de l'e-mail.
- Compte existant : fenêtre « Choisis ton pseudo » à la première ouverture du profil, préremplie.
- Nom et avatar se modifient sur le profil (mode « Modifier ») ET dans Paramètres.
- Son propre profil s'ouvre en lecture, avec un bouton « Modifier ».
- Amitié réciproque seule ; ajout par e-mail OU `@pseudo` ; pas de lien d'invitation, pas de
  blocage : retirer un ami coupe tout.

### Visibilité et vitrine

- Trois niveaux : **Privé**, **Amis** (tous les amis), **Public**. Éléments : grille du temps
  travaillé, habitudes, OKR, tâches faites, stats de la semaine. Les listes de tâches sont retirées.
- **Grille du temps travaillé**, élément principal : en tête de toutes les vues du profil (le
  sien, celui d'un ami, `@pseudo`), pleine largeur sous l'identité. Style GitHub : une case par
  jour sur **26 semaines**, cinq teintes à **paliers fixes** (0, moins de 1 h, 1 à 3 h, 3 à 6 h,
  6 h et plus). Au-dessus, le total d'heures de la période ; au survol (au toucher sur mobile), le
  total du jour seul (« 3 h 20, mardi 4 mars »).
  - Temps travaillé = même définition que la page Statistiques : temps estimé des tâches faites,
    des habitudes cochées, des KR avancés, durée des événements ; ici **chaque occurrence** d'un
    événement récurrent compte (Statistiques garde son calcul).
  - **Tout compte**, privé compris : la grille ne montre qu'un total par jour, jamais un élément.
  - Son propre niveau, **Privé par défaut**, réglé dans une section « Temps travaillé » en tête
    du mode « Modifier ».
- Réglage sur le profil seulement, en mode « Modifier », rangé en sections **Temps travaillé**,
  **Habitudes**, **OKR**, **Tâches**, **Événements**, **Catégories** : dans chacune, sa stat, ses
  éléments et sa préférence « par défaut » pour les éléments nouveaux (Privé tant que rien n'est
  réglé). Plus l'interrupteur global « Profil public », **OFF par défaut**.
- **Catégories** : une catégorie se règle Privé / Amis / Public ; ses OKR et ses tâches la suivent
  (option « Comme la catégorie »), ses sous-catégories en héritent. Le réglage propre d'un élément
  l'emporte sur sa catégorie. Les habitudes n'ont pas de catégorie. Sans catégorie : une tâche
  est privée, un OKR prend son réglage propre (préférence à la création).
- Tâches montrées : **faites sur les 7 derniers jours** seulement. Réglage propre dans la fiche
  tâche (maquette 407), réservé au propriétaire (un collaborateur éditeur ne le change pas).
- Repasser en Privé retire l'élément partout, tout de suite.
- Habitude : nom, icône, couleur, série en cours et record, calendrier des coches (12 semaines),
  taux de réussite sur 30 jours.
- OKR : titre, résultats clés (valeur et cible), progression, échéance.
- Stats des 7 derniers jours glissants, **chacune avec son propre niveau** : tâches terminées
  (section Tâches), habitudes tenues sur jours prévus (Habitudes), KR avancés (OKR), temps
  planifié à l'agenda, chaque occurrence des récurrents comptée (Événements).

### Profil `@pseudo`

- `thecosmo.app/@pseudo` : consultation seule, aucune interaction.
  - Visiteur, interrupteur ON : ce qui est Public ; page indexée, même vide.
  - Visiteur, interrupteur OFF : nom et avatar, « profil privé », `noindex`.
  - Ami connecté : en plus, ce qui est réglé en Amis.
  - Propriétaire connecté : tout, chaque élément privé marqué « Privé » (décision d'Axel, 2026-12-12) ; aucun visiteur ne le voit.
- Bandeau discret « Fait avec Cosmo » en pied de page, sans bouton d'inscription.
- Aperçu du lien sur X / LinkedIn : carte fixe (logo, avatar, nom, `@pseudo`), sans activité.
- « Signaler » : comptes connectés seulement, motif à choisir ; alerte console admin et Discord ;
  Axel masque le profil à la main. Profil masqué : 404 pour tous.

### Votre activité (privée)

- Onglet du profil, visible du seul propriétaire : c'est le **rapport de la semaine existant**
  (`WeeklyReportView` : 4 chiffres, grille des habitudes lundi à dimanche, barres d'OKR), semaine
  en cours et semaines précédentes par flèches. Pas de chronologie, aucun partage.

### Onglets du profil

- **Profil** (par défaut) : grille du temps travaillé en tête, vitrine, stats, bouton Modifier. **Votre activité**. **Amis** : liste,
  demandes, champ d'ajout.
- Profil d'un ami : ce qu'il a rendu visible, tâches partagées entre nous, « Retirer l'ami ». On
  l'ouvre depuis l'onglet Amis, l'avatar d'un collaborateur, ou son adresse `@pseudo`.
- Démo : deux ou trois amis fictifs préremplis.

### Retiré par décision d'Axel

- Fil d'activité, bravos, commentaires et leurs notifications ; lien d'invitation, abonnements,
  blocage ; bio, lien, bannière ; « motifs » ; listes de tâches dans le profil.
- **Tout partage** : ni bouton « Partager ma semaine », ni image. Le partage hebdo déjà sur `main`
  (mig. `268`, `/weekly-report`, `/hebdo/:token`) est **masqué** : sa carte dans Paramètres
  (`WeeklyReportCard`) et le rappel du dimanche (`WeeklyReportReminder`) disparaissent ; code et
  migration restent.
- Mesure d'activation et critère d'abandon : non pris en compte (décision d'Axel, écart à l'ADR 0013).

## Phase 2 · Migrations, UX, manière d'implémenter

### Données : `269_profil_social.sql` (non appliquée)

Rangée dans `supabase/migration-differee/` : hors de toute base rejouée, elle ne bloque ni
`contrat-donnees` ni `ci-vert`. Numéro provisoire (266 à 268 pris sur `main`) : relire le ledger
le jour de l'application.

| Objet | Rôle | Qui y accède |
|---|---|---|
| `profiles.username` + index unique, CHECK de format | pseudo | propriétaire en écriture (GRANT par colonne) |
| `profiles.public_profile`, `default_visibility_habits`, `default_visibility_okrs`, `stats_tasks_visibility`, `stats_habits_visibility`, `stats_kr_visibility`, `stats_agenda_visibility`, `worktime_visibility` | interrupteur, préférences, une visibilité par stat et une pour la grille | propriétaire |
| `habits.visibility` (NOT NULL), `okrs.visibility`, `tasks.visibility`, `categories.visibility` (NULL = suivre la catégorie) | niveau par élément | propriétaire (UPDATE) ; posé à l'INSERT par trigger (`set_initial_visibility`) |
| trigger `tasks_visibility_owner_only` | refuse qu'un collaborateur change la visibilité d'une tâche (`visibility_owner_only`) | INVOKER |
| triggers `profiles_assign_username`, `profiles_username_rules` | pseudo d'un nouveau compte ; refus des réservés | INVOKER |
| `available_username`, `suggest_my_username` | premier pseudo libre ; proposition de la fenêtre | authenticated |
| `get_profile(p_username, p_user, p_today)` | seule lecture d'un profil ; niveau propriétaire / ami / visiteur ; NULL si inconnu ou suspendu | anon, authenticated |
| `_profile_habits`, `_profile_okrs`, `_profile_tasks`, `_weekly_stats`, `_work_time_days`, `_category_visibility` | calculs internes (`_work_time_days` : minutes par jour sur 182 jours, jours non nuls seuls) | aucun client |
| `send_friend_request_by_username` | demande sans révéler l'e-mail (`email = '@pseudo'`) ; 20 par jour | authenticated |
| `profile_reports`, `profile_moderation` | signalements, suspensions | aucune policy, aucun GRANT |
| `report_profile` | signalement (5 par jour, un ouvert par cible), alerte Discord par `cosmo_ops_webhook` | authenticated |
| `get_admin_profile_reports`, `admin_set_profile_suspension` | console admin | gardées par `is_admin()` |

- ⚠️ Les séries sont calculées à trois endroits (`streak.ts`, `get_my_habits`, `_profile_habits`) :
  la preuve 269 compare les deux SQL ; toute retouche de l'un se reporte aux autres.
- ⚠️ Stats, grille et récurrences calculées en UTC côté serveur (un visiteur n'a pas le fuseau du
  propriétaire) ; le client déplie en heure locale : écart possible d'une occurrence ou d'un jour
  en bord de fenêtre.
- ⚠️ Le temps travaillé est défini à deux endroits (`get_work_time_stats`, `_work_time_days`) : une
  retouche de l'un se reporte à l'autre (sauf le dépliage des récurrents, voulu).
- ⚠️ Conséquence de « 404 pour tous » : le propriétaire d'un profil suspendu voit aussi un 404.

### Preuve : `supabase/proofs/269.proof.sql`

- 33 vérifications acteur par acteur (anon, propriétaire, ami, inconnu, non-admin), verte en
  local sur PGlite (schéma du dépôt rejoué derrière `supabase-shim.sql`) ; passe témoin sans la
  migration : échec. Inscrite dans `e2e/rls/preuves-dette-sql.test.ts` (texte embarqué contrôlé).
- 🔴 La préprod (`SUPABASE_PREPROD_DB_URL`) est absente de ce poste : `npm run preuve:preprod -- 269`
  se joue en phase 5 (décision d'Axel). Sans « PREUVE-ANNULEE 0 ECHEC » en préprod, on n'applique pas.

### Module `src/modules/profile/`

- Fichiers : `types.ts`, `constants.ts` (clés React Query), `repository.ts`,
  `supabase.repository.ts` (RPC ci-dessus), `local.repository.ts` + `local.seed.ts` (démo),
  `hooks.ts`, `username.ts` (même dérivation que la SQL, pour la démo), `index.ts`, `CLAUDE.md`.
- Interface : `getProfile({ username } | { userId })`, `updateMyProfile`, `setItemVisibility`,
  `setPreferences`, `suggestUsername`, `sendFriendRequestByUsername`, `reportProfile`.
  « Votre activité » réutilise le module `weekly-share` (`buildWeeklySnapshot`), sans RPC.
- Démo : profil, préférences et visibilités en `localStorage` (`safeParse`) ; amis fictifs avec
  habitudes et OKR visibles ; signalement et console admin absents (pas de second compte).
- `habits`, `okrs`, `tasks`, `categories` : champ `visibility` au type et au `mapToDb` (UPDATE
  seulement : l'INSERT le reçoit du trigger).
- Démo : la grille additionne les mêmes sources en `localStorage` (même définition, récurrents
  dépliés par `src/modules/events/recurrence.ts`).
- Erreurs : clés `api.username_reserved`, `api.visibility_owner_only`, `api.friend_user_not_found`, `api.already_friends`,
  `api.rate_limited`, `api.admin_required` dans `errors.json` ; doublon de pseudo (`23505` sur
  `profiles_username_key`) → `api.username_taken`.

### Écrans et composants

- `components/layout/AccountMenu.tsx` (`ui/dropdown-menu`), `UserAvatar` (initiales, couleur
  stable) ; le total de `InboxMenu` sort dans un hook `useInboxPendingCount` partagé (avatar,
  menu, bouton de l'Aperçu), et `InboxMenu` accepte une ancre (bouton de l'Aperçu ou avatar) ;
  ⚠️ ce hook monte dans `Layout` : ses requêtes partent sur toutes les pages, à mesurer ; la déconnexion réutilise la confirmation existante (`confirmLogout` de
  `src/pages/settings/useAccountActions.ts`), sans nouvelle modale.
- Routes protégées : `/profile` (onglet Profil), `/profile/activity`, `/profile/friends`,
  `/profile/friends/:userId` (ami sans pseudo). Namespace i18n `profile` ajouté à la liste de
  `lazyWithRetry`.
- Route publique `/:handle` (dernière, n'accepte que `@…`, sinon `NotFoundPage`) :
  `PublicProfilePage`, connecté ou non ; le propriétaire y trouve un lien vers `/profile`.
- Serveur (Vercel) : réécriture `/@:handle` vers `api/profile-page.ts` (edge), qui appelle
  `get_profile` avec la clé publique et injecte `<title>`, `robots` (index si interrupteur ON,
  sinon `noindex`), `og:image` ; 404 réel si NULL. `api/profile-og.ts` dessine la carte fixe
  (dépendance `@vercel/og`). Variables au contrat `check:env`.
- Profil : `WorkTimeGrid` (26 semaines, paliers fixes, en tête), `ProfileShowcase` (habitudes
  avec calendrier 12 semaines, OKR, tâches faites, stats), `ProfileEditPanel` (identité, sélecteur
  Privé / Amis / Public par ligne, sections dont Temps travaillé et Catégories, préférences,
  interrupteur), sélecteur de visibilité dans la fiche tâche, `UsernameDialog`, `ActivityTab`
  (`WeeklyReportView` existant, flèches de semaine, sans partage), `FriendsTab`
  (réutilise les hooks `friends` et `RemoveFriendConfirm`), `ReportProfileDialog`.
- Admin : carte « Signalements » (liste, Masquer / Rétablir).
- Paramètres : retrait de `WeeklyReportCard` ; App : retrait de `WeeklyReportReminder`.

### Lots de la phase 4 (dans l'ordre)

1. Données : module `profile`, champs `visibility`, mappers, démo complète.
2. Menu compte, avatar, boîte de réception depuis l'avatar, déconnexion confirmée, feuille
   « Plus », pastilles.
3. Page Profil : grille du temps travaillé, vitrine, mode « Modifier » (catégories comprises),
   sélecteur de la fiche tâche, fenêtre de pseudo, préférences, interrupteur.
4. Amis : onglet, ajout par `@pseudo`, profil d'un ami, ouverture depuis un collaborateur.
5. Votre activité (rapport de la semaine existant, semaines précédentes).
6. Profil `@pseudo` public, fonctions Vercel (meta, carte), signalement, carte admin.
7. Masquage du partage hebdo ; politique de confidentialité et registre RGPD (pseudo, profil
   public, signalements) prêts AVANT la phase 6. Décisions d'Axel : signalement traité gardé
   1 an (purge `cosmo-prune-profile-reports`, mig. `269`) ; Discord inscrit comme destinataire ;
   pages `/hebdo/:token` déjà publiées laissées en ligne.
   - ⚠️ Phase 6, en déplaçant la 269 dans `supabase/migration/` : inscrire `profile_moderation`
     dans `check-erasure-coverage.mjs` (cascade) et `check-portability-export.mjs` (non exportée,
     décision d'administration) ; ces gardes ne lisent que les migrations appliquées.

### Questions restantes pour Axel

- Les profils publics vont-ils dans le sitemap ? (non prévu à ce stade)
- Barre du bas mobile : l'onglet Accueil garde-t-il sa pastille de demandes d'ami, ou le total
  de la boîte passe-t-il sur « Plus » ? (lot 2 : inchangé, la proposition ne règle que le desktop)
- En-tête de la feuille « Plus » : garde-t-il l'e-mail sous le nom ? (lot 2 : gardé ; le menu
  desktop n'en a pas)

## 1. Problème

Le bas de la navigation n'ouvre que les Paramètres : le compte (profil, déconnexion) n'a pas
d'entrée claire sur bureau. Tout ce qu'un utilisateur fait dans Cosmo reste invisible hors de
l'app : rien ne lui permet de montrer ses habitudes ou ses objectifs à ses amis, ni au public.

## 2. Preuve d'usage

Aucune demande utilisateur relevée à ce jour pour un profil. Ce qui existe : le partage de tâches
entre amis (module `friends`). La motivation est l'acquisition, pas une demande.

## 3. Maquette

Rendues dans la conversation, numérotées comme le catalogue des maquettes (suite de 379). Choix
d'Axel :

| N° | Écran | Décision |
|---|---|---|
| 396 | Menu compte (380 + Statistiques) | Retenue : texte seul, sans icônes ; 381 (icônes) écartée |
| 382 | Barre étendue : avatar et nom en bas | Retenue |
| 391 | Feuille « Plus » mobile sans icônes | Retenue (remplace 383) |
| 384 | Confirmation de déconnexion | Non refaite : la modale existe (`confirmLogout`) |
| 386 | Vitrine bureau en deux colonnes (identité et stats à gauche) | Retenue ; 385 écartée (tuiles en grille « trop IA ») ; ⚠️ bouton « Modifier » à redessiner |
| 387 | Vitrine mobile | Retenue |
| 389 | Fenêtre « Choisis ton pseudo » | Retenue, **sans** sous-texte |
| 390 | Mode « Modifier » par sections Habitudes, OKR, Tâches, Événements | Retenue (remplace 388) : « par défaut » sur les préférences, sans mention Google |
| 392, 393 | Votre activité en chronologie | Écartées (« trop fliqué ») ; remplacées par 403, 404 |
| 403, 404 | Votre activité = rapport de la semaine existant, flèches de semaine, bureau et mobile | Retenues |
| 405 | Section « Catégories » du mode « Modifier », option « Comme la catégorie » | Retenue |
| 406 | Vitrine avec les tâches faites de la semaine | Retenue |
| 407 | Sélecteur de visibilité dans la fiche tâche | Retenue |
| 408, 409 | Grille du temps travaillé en tête du profil, bureau et mobile | Retenues |
| 410 | Section « Temps travaillé » en tête du mode « Modifier » | Retenue |
| 411 | Menu de l'avatar avec « Boîte de réception » et la bulle ancrée à l'avatar | Retenue |
| 412 | Feuille « Plus » mobile avec « Boîte de réception » | Retenue |
| 394 | Onglet Amis | Retenue |
| 395 | Profil d'un ami | Retenue |
| 397, 398 | Profil public, bureau et mobile | Retenues |
| 399 | Profil privé (OFF) | Retenue |
| 400 | Fenêtre « Signaler » | Retenue |
| 401 | Carte admin « Signalements » | Retenue |
| 402 | Aperçu du lien (carte fixe) | Retenue |

Ce que les maquettes ne montrent pas : états vides (aucun ami, aucune activité), chargement,
erreurs (pseudo pris, réservé), thème Gris, clavier et lecteur d'écran.

## 4. Test auprès de N utilisateurs

## 5. Mesure d'activation

Non prise en compte (décision d'Axel).

## 6. Critère d'abandon

Non pris en compte (décision d'Axel).

## Décision et suite
