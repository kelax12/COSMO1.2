# Proposition de fonctionnalité · Menu compte (avatar) et page Profil

> Gabarit : [`GABARIT.md`](./GABARIT.md), règle : [ADR 0013](../adr/0013-validation-d-usage-avant-toute-fonctionnalite-longue.md).
> Source des features : plan d'acquisition « Objectif 2K » (hors dépôt), branche 8 « Features ».
> Toutes les décisions sont celles d'Axel, question par question : rien n'est ajouté au-delà.
> 🔴 Tout le code de ce chantier vit sur la branche `feat/profil-social`, jamais sur `main` avant la phase 6.

- **Titre** : Menu compte par l'avatar, page Profil (vitrine, Votre activité, Amis), profil `@pseudo`
- **Auteur** et **date** : Axel avec Claude, 2026-11-29 (phase 1), 2026-12-06 (phase 2)
- **Estimation** : 3 semaines (phase 4), d'après le découpage en lots de la phase 2
- **Statut** : proposée (phases 1 et 2 faites)

## Déroulé en six phases

| Phase | Objet | Livrable | État |
|---|---|---|---|
| 1 | Plan : features et idée | Section « Phase 1 » | Fait |
| 2 | Migrations, UX, manière d'implémenter | Section « Phase 2 », `supabase/migration-differee/269_profil_social.sql`, `supabase/proofs/269.proof.sql` | Fait : rien d'appliqué, preuve verte en local (PGlite), à rejouer en préprod |
| 3 | UI en maquettes | Maquettes dans la conversation, mobile ET bureau, rubrique 3 remplie | À faire |
| 4 | Implémentation | Lots 1 à 7 ci-dessous, sur `feat/profil-social`, double mode | À faire |
| 5 | Tests | Preuve 269 en préprod, Vitest, specs e2e ciblées, a11y clavier, test 5 utilisateurs | À faire |
| 6 | Production | Migration appliquée à la main, politique de confidentialité en ligne, `npm run pousser` | À faire, sur feu vert d'Axel |

## Phase 1 · Les features et l'idée

### L'idée

Le bas de la barre de navigation devient l'entrée du **compte** : l'avatar remplace l'icône
Paramètres et ouvre un menu. Derrière, une page **Profil** où chacun décide de ce qu'il montre
(habitudes, OKR, stats de la semaine) : à personne, à ses amis, ou au public. Un profil se
**consulte**, rien de plus : pas de fil, pas de réaction, pas de commentaire, pas de partage.

### Menu compte

- Bouton du bas de la barre latérale (`Layout.tsx`, `CompanyItems`) : l'avatar remplace l'icône
  `Settings`. Sans photo : initiales sur une couleur stable calculée à partir du compte. Barre
  réduite : avatar seul ; barre étendue : avatar et nom.
- Menu ancré au bouton : en-tête avatar et nom (pas d'e-mail), puis **Profil**, **Paramètres**,
  **Votre activité** (onglet du profil), **Déconnexion** avec confirmation « Se déconnecter ? ».
- Démo : les quatre entrées ; « Déconnexion » devient « Quitter la démo ».
- Même bouton et même menu en mode entreprise.
- La pastille de demande d'ami quitte l'entrée Tableau de bord pour l'avatar et l'entrée Profil.
- Mobile : la feuille « Plus » garde son en-tête avatar, qui ouvre le Profil, et gagne « Votre
  activité » ; déconnexion avec la même confirmation.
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

- Trois niveaux : **Privé**, **Amis** (tous les amis), **Public**. Éléments : habitudes, OKR,
  stats de la semaine. Les listes de tâches sont retirées.
- Réglage sur le profil seulement, en mode « Modifier » : une ligne par élément, plus
  l'interrupteur global « Profil public », **OFF par défaut**, et une préférence par type pour les
  éléments nouveaux (Privé tant que rien n'est réglé).
- Repasser en Privé retire l'élément partout, tout de suite.
- Habitude : nom, icône, couleur, série en cours et record, calendrier des coches (12 semaines),
  taux de réussite sur 30 jours.
- OKR : titre, résultats clés (valeur et cible), progression, échéance.
- Stats des 7 derniers jours glissants : tâches terminées, habitudes tenues (coches sur jours
  prévus), KR avancés, temps planifié à l'agenda (chaque occurrence des récurrents comptée).

### Profil `@pseudo`

- `thecosmo.app/@pseudo` : consultation seule, aucune interaction.
  - Visiteur, interrupteur ON : ce qui est Public ; page indexée, même vide.
  - Visiteur, interrupteur OFF : nom et avatar, « profil privé », `noindex`.
  - Ami connecté : en plus, ce qui est réglé en Amis.
- Bandeau discret « Fait avec Cosmo » en pied de page, sans bouton d'inscription.
- Passer un élément en Public affiche « visible sur Google ».
- Aperçu du lien sur X / LinkedIn : carte fixe (logo, avatar, nom, `@pseudo`), sans activité.
- « Signaler » : comptes connectés seulement, motif à choisir ; alerte console admin et Discord ;
  Axel masque le profil à la main. Profil masqué : 404 pour tous.

### Votre activité (privée)

- Onglet du profil, visible du seul propriétaire. Événements : tâche terminée, habitude cochée,
  KR avancé, OKR créé ; historique depuis toujours.
- En haut, résumé de la semaine ; dessous, chronologie par jour ; filtres par type et période.

### Onglets du profil

- **Profil** (par défaut) : vitrine, stats, bouton Modifier. **Votre activité**. **Amis** : liste,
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
| `profiles.public_profile`, `default_visibility_habits`, `default_visibility_okrs`, `weekly_stats_visibility` | interrupteur, préférences | propriétaire |
| `habits.visibility`, `okrs.visibility` | niveau par élément | propriétaire (UPDATE) ; posé à l'INSERT par trigger depuis la préférence |
| triggers `profiles_assign_username`, `profiles_username_rules` | pseudo d'un nouveau compte ; refus des réservés | INVOKER |
| `available_username`, `suggest_my_username` | premier pseudo libre ; proposition de la fenêtre | authenticated |
| `get_profile(p_username, p_user, p_today)` | seule lecture d'un profil ; niveau propriétaire / ami / visiteur ; NULL si inconnu ou suspendu | anon, authenticated |
| `_profile_habits`, `_profile_okrs`, `_weekly_stats` | calculs internes | aucun client |
| `send_friend_request_by_username` | demande sans révéler l'e-mail (`email = '@pseudo'`) ; 20 par jour | authenticated |
| `profile_reports`, `profile_moderation` | signalements, suspensions | aucune policy, aucun GRANT |
| `report_profile` | signalement (5 par jour, un ouvert par cible), alerte Discord par `cosmo_ops_webhook` | authenticated |
| `get_admin_profile_reports`, `admin_set_profile_suspension` | console admin | gardées par `is_admin()` |
| `get_my_activity` | chronologie paginée, filtrée par `user_id = auth.uid()` | authenticated (INVOKER) |

- ⚠️ Les séries sont calculées à trois endroits (`streak.ts`, `get_my_habits`, `_profile_habits`) :
  la preuve 269 compare les deux SQL ; toute retouche de l'un se reporte aux autres.
- ⚠️ Stats et récurrences calculées en UTC côté serveur ; le client déplie en heure locale : écart
  possible d'une occurrence en bord de fenêtre.
- ⚠️ Conséquence de « 404 pour tous » : le propriétaire d'un profil suspendu voit aussi un 404.

### Preuve : `supabase/proofs/269.proof.sql`

- 24 vérifications acteur par acteur (anon, propriétaire, ami, inconnu, non-admin), verte en
  local sur PGlite (schéma du dépôt rejoué derrière `supabase-shim.sql`) ; passe témoin sans la
  migration : échec. Inscrite dans `e2e/rls/preuves-dette-sql.test.ts` (texte embarqué contrôlé).
- 🔴 La préprod (`SUPABASE_PREPROD_DB_URL`) est absente de ce poste : `npm run preuve:preprod -- 269`
  se joue en phase 5 (décision d'Axel). Sans « PREUVE-ANNULEE 0 ECHEC » en préprod, on n'applique pas.

### Module `src/modules/profile/`

- Fichiers : `types.ts`, `constants.ts` (clés React Query), `repository.ts`,
  `supabase.repository.ts` (RPC ci-dessus), `local.repository.ts` + `local.seed.ts` (démo),
  `hooks.ts`, `username.ts` (même dérivation que la SQL, pour la démo), `index.ts`, `CLAUDE.md`.
- Interface : `getProfile({ username } | { userId })`, `updateMyProfile`, `setItemVisibility`,
  `setPreferences`, `suggestUsername`, `sendFriendRequestByUsername`, `reportProfile`,
  `getMyActivity` (pagination par curseur, `useInfiniteQuery`).
- Démo : profil, préférences et visibilités en `localStorage` (`safeParse`) ; amis fictifs avec
  habitudes et OKR visibles ; signalement et console admin absents (pas de second compte).
- `habits` et `okrs` : champ `visibility` au type et au `mapToDb` (UPDATE seulement : l'INSERT
  le reçoit du trigger).
- Erreurs : clés `api.username_reserved`, `api.friend_user_not_found`, `api.already_friends`,
  `api.rate_limited`, `api.admin_required` dans `errors.json` ; doublon de pseudo (`23505` sur
  `profiles_username_key`) → `api.username_taken`.

### Écrans et composants

- `components/layout/AccountMenu.tsx` (`ui/dropdown-menu`), `UserAvatar` (initiales, couleur
  stable), confirmation de déconnexion en `ui/alert-dialog`.
- Routes protégées : `/profile` (onglet Profil), `/profile/activity`, `/profile/friends`,
  `/profile/friends/:userId` (ami sans pseudo). Namespace i18n `profile` ajouté à la liste de
  `lazyWithRetry`.
- Route publique `/:handle` (dernière, n'accepte que `@…`, sinon `NotFoundPage`) :
  `PublicProfilePage`, connecté ou non ; le propriétaire y trouve un lien vers `/profile`.
- Serveur (Vercel) : réécriture `/@:handle` vers `api/profile-page.ts` (edge), qui appelle
  `get_profile` avec la clé publique et injecte `<title>`, `robots` (index si interrupteur ON,
  sinon `noindex`), `og:image` ; 404 réel si NULL. `api/profile-og.ts` dessine la carte fixe
  (dépendance `@vercel/og`). Variables au contrat `check:env`.
- Profil : `ProfileShowcase` (cartes habitude avec calendrier 12 semaines, cartes OKR, 4 tuiles
  de stats), `ProfileEditPanel` (identité, sélecteur Privé / Amis / Public par ligne,
  préférences, interrupteur avec l'avertissement Google), `UsernameDialog`, `ActivityTab`
  (résumé, chronologie par jour, puces de type, période par `DatePicker`), `FriendsTab`
  (réutilise les hooks `friends` et `RemoveFriendConfirm`), `ReportProfileDialog`.
- Admin : carte « Signalements » (liste, Masquer / Rétablir).
- Paramètres : retrait de `WeeklyReportCard` ; App : retrait de `WeeklyReportReminder`.

### Lots de la phase 4 (dans l'ordre)

1. Données : module `profile`, champs `visibility`, mappers, démo complète.
2. Menu compte, avatar, déconnexion confirmée, feuille « Plus », pastille déplacée.
3. Page Profil : vitrine, mode « Modifier », fenêtre de pseudo, préférences, interrupteur.
4. Amis : onglet, ajout par `@pseudo`, profil d'un ami, ouverture depuis un collaborateur.
5. Votre activité.
6. Profil `@pseudo` public, fonctions Vercel (meta, carte), signalement, carte admin.
7. Masquage du partage hebdo ; politique de confidentialité et registre RGPD (pseudo, profil
   public, signalements) prêts AVANT la phase 6.

### Questions restantes pour Axel

- Les pages `/hebdo/:token` déjà publiées restent-elles en ligne, ou sont-elles désactivées ?
- Les profils publics vont-ils dans le sitemap ? (non prévu à ce stade)

## 1. Problème

Le bas de la navigation n'ouvre que les Paramètres : le compte (profil, déconnexion) n'a pas
d'entrée claire sur bureau. Tout ce qu'un utilisateur fait dans Cosmo reste invisible hors de
l'app : rien ne lui permet de montrer ses habitudes ou ses objectifs à ses amis, ni au public.

## 2. Preuve d'usage

Aucune demande utilisateur relevée à ce jour pour un profil. Ce qui existe : le partage de tâches
entre amis (module `friends`). La motivation est l'acquisition, pas une demande.

## 3. Maquette

## 4. Test auprès de N utilisateurs

## 5. Mesure d'activation

Non prise en compte (décision d'Axel).

## 6. Critère d'abandon

Non pris en compte (décision d'Axel).

## Décision et suite
