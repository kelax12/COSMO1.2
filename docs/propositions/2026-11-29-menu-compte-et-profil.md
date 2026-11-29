# Proposition de fonctionnalité · Menu compte (avatar) et page Profil

> Gabarit : [`GABARIT.md`](./GABARIT.md), règle : [ADR 0013](../adr/0013-validation-d-usage-avant-toute-fonctionnalite-longue.md).
> Source des features : plan d'acquisition « Objectif 2K » (hors dépôt), branche 8 « Features »,
> groupes « Aspect social : profils et amis » et « Partage hebdo » ; cadrage P1 du plan SEO.

- **Titre** : Menu compte par l'avatar, page Profil sociale, page « Votre activité »
- **Auteur** et **date** : Axel avec Claude, 2026-11-29
- **Estimation** : menu compte, 2 jours ; profil, amis, partage hebdo et activité, 3 à 4 semaines (affinée en phase 2)
- **Statut** : proposée (phase 1 écrite)

## Déroulé en six phases

| Phase | Objet | Livrable | Porte de sortie |
|---|---|---|---|
| 1 | Plan : features et idée | Ce document | Axel valide la liste et tranche les décisions D1 à D8 |
| 2 | Migrations, UX, manière d'implémenter | Section « Phase 2 » ajoutée ici : schéma, RLS, mode démo, parcours, lots, mesure d'activation fixée | Migrations écrites et prouvées en `BEGIN … ROLLBACK`, rien d'appliqué |
| 3 | UI en maquettes | Maquettes rendues dans la conversation, mobile ET bureau, rubrique 3 remplie | Axel choisit une maquette par écran |
| 4 | Implémentation | Code par lots (A à E ci-dessous), une branche, double mode | Chaque lot marche en démo ET en Supabase |
| 5 | Tests | Vitest, `test:rls`, specs e2e ciblées, a11y clavier, test auprès de 5 utilisateurs (rubrique 4) | Tout vert, test utilisateur lu |
| 6 | Production | Migrations appliquées à la main, politique de confidentialité en ligne, `npm run pousser` | `faille.md` § « Ordre de priorité avant déploiement prod » relu ; date de lecture posée |

## Phase 1 · Les features et l'idée

### L'idée

Le bas de la barre de navigation devient l'entrée du **compte** : l'avatar remplace l'icône
Paramètres et ouvre un menu. Derrière, une page **Profil** qui transforme Cosmo en « Strava de la
productivité » : chacun choisit ce qu'il montre (habitudes, OKR, semaine), à ses amis ou au public,
et chaque partage public ramène un lien vers `thecosmo.app`. Le profil sert l'acquisition par deux
boucles : l'invitation d'amis (inscriptions) et la page publique partagée (domaines référents, le
frein actuel du SEO).

### Lot A · Menu compte (indépendant, peut partir seul)

- **A1** Bouton du bas de la barre latérale (`Layout.tsx`, `CompanyItems`) : l'icône `Settings`
  devient l'avatar (`user.avatar`, sinon initiales sur fond de couleur stable), barre réduite et
  étendue.
- **A2** Clic : menu ancré au bouton (`ui/dropdown-menu`, focus piégé, flèches, Échap, retour du
  focus) avec en tête le nom et l'e-mail, puis quatre entrées :
  1. **Profil** → nouvelle route protégée (slug à fixer en phase 2)
  2. **Paramètres** → `/settings`
  3. **Votre activité** → nouvelle route protégée (ou onglet du profil, D2)
  4. **Déconnexion** → même chemin que `MobileMoreSheet` (`logout()`), en démo « quitter la démo »
- **A3** Mobile : la feuille « Plus » (`MobileMoreSheet`) a déjà l'avatar, Paramètres et
  Déconnexion ; son en-tête avatar ouvre Profil et elle gagne « Votre activité » (D3).
- **A4** Pastille sur l'avatar quand une demande d'ami attend (aujourd'hui portée par l'entrée
  Tableau de bord).

### Lot B · Profil : identité et amis (réutilise l'existant)

- **B1** Identité : avatar (envoi existant, `useAvatarUpload`), nom affiché, bio courte, pseudo
  unique servant d'adresse publique (D4). Base : table `profiles` (`display_name`, `avatar_url`).
- **B2** Amis : liste, demandes reçues et envoyées, retrait (module `friends` existant), regroupés
  sur le profil.
- **B3** Inviter un ami par lien : lien personnel, distinct des `share_links` de tâche, qui crée
  la demande d'ami à l'inscription ; source d'acquisition mesurable.
- **B4** Suivre sans réciprocité (abonnement) ou amitié réciproque seule (D6).

### Lot C · Visibilité et vitrine

- **C1** Réglage par élément : **privé** (défaut), **amis**, **public**, sur une habitude, un OKR,
  les stats de la semaine. Opt-in, rien n'est visible tant que l'utilisateur ne l'a pas choisi.
- **C2** Vitrine du profil : habitudes rendues visibles avec leur série, OKR avec leur progression.
- **C3** Stats de productivité de la semaine (tâches faites, habitudes tenues, KR avancés),
  affichées seulement si l'utilisateur le veut.
- **C4** « Motifs » : à préciser au prochain vocal (D5).

### Lot D · Partage hebdo, le « Strava de la productivité » (P1)

- **D1** Image du tableau d'habitudes générée chaque semaine.
- **D2** Rapport d'activité de la semaine (tâches, habitudes, OKR), source commune avec « Votre activité ».
- **D3** Boutons de partage X, LinkedIn, Instagram (D7).
- **D4** Page publique « Fait avec Cosmo » avec lien vers l'accueil (backlink), image OG dédiée.
- **D5** `noindex` par défaut, indexée seulement à la demande explicite de l'auteur.
- **D6** Notification du dimanche « ton rapport est prêt ».
- **D7** Signalement d'une page publique et retrait de l'indexation si vide ou abusive.
- **D8** Pont avec le défi public de 30 jours de l'opération Nouvel An (branche 7), si retenu.

### Lot E · Votre activité et fil des amis

- **E1** « Votre activité » : chronologie privée par semaine de ce que l'on a fait (tâche terminée,
  habitude cochée, KR avancé, OKR créé). Différence avec Statistiques : une liste datée, pas des
  graphiques.
- **E2** Fil d'activité des amis : uniquement ce que chaque ami a rendu visible aux amis ou au public.

### Contraintes posées dès maintenant

- 🔴 Double mode : chaque lot marche en démo (`local.repository.ts`) ET en Supabase.
- 🔴 La RLS est la frontière ; lecture publique par vue ou RPC dédiée, jamais une table ouverte à
  `anon` ; jeton de page publique non devinable et révocable.
- 🔴 Politique de confidentialité et registre RGPD mis à jour AVANT la mise en ligne du lot C.
- ❌ Aucune gate `isPremium()` : partage et social restent gratuits.
- ❌ Aucun canal Realtime dans un écran : le fil d'amis passe par React Query, ou par un canal monté
  une fois dans `App.tsx`.
- ✅ fr et en dans les catalogues ; a11y clavier du menu et des réglages de visibilité.
- ⚠️ Le travail « mentions entreprise dans l'inbox perso » (branche 8) vit dans sa propre branche
  `inbox-mentions` : hors de cette proposition.

### Décisions à trancher par Axel avant la phase 2

- **D1** Ce qui peut devenir public : habitudes, OKR, stats hebdo, autre chose ?
- **D2** « Votre activité » : page à part ou onglet du profil ?
- **D3** Mobile : même menu par l'avatar, ou feuille « Plus » enrichie ?
- **D4** Pseudo public obligatoire pour avoir une page publique ?
- **D5** « Motifs » : de quoi s'agit-il ?
- **D6** Amitié réciproque seule, ou abonnement à sens unique en plus ?
- **D7** Réseaux de partage retenus (X, LinkedIn, Instagram, autres) ?
- **D8** Ordre de livraison : lot A seul d'abord (proposé), puis B, C, D, E ?

## 1. Problème

Le bas de la navigation n'ouvre que les Paramètres : le compte (profil, déconnexion) n'a pas
d'entrée claire sur bureau. Côté produit, tout ce qu'un utilisateur fait dans Cosmo reste invisible
hors de l'app : rien ne l'incite à inviter un ami ni à montrer sa semaine, donc aucune boucle
d'acquisition ne part des utilisateurs eux-mêmes, alors que le SEO bute sur l'absence de domaines
référents.

## 2. Preuve d'usage

Aucune demande utilisateur relevée à ce jour pour un profil public. Ce qui existe : le partage de
tâches entre amis (module `friends`), dont l'usage réel est à mesurer en phase 2 (nombre de comptes
ayant au moins un ami, lecture par le CLI ou en SQL de lecture). La motivation est l'acquisition,
pas une demande : cette rubrique reste à étayer, et le test de la rubrique 4 tranche.

## 3. Maquette

## 4. Test auprès de N utilisateurs

## 5. Mesure d'activation

- **Action clé** (proposée) : régler au moins un élément en « amis » ou « public », ou publier un partage hebdo
- **Part visée** (proposée) : 10 % des utilisateurs actifs exposés, sur 30 jours
- **Comment c'est mesuré** : comptage en base des réglages de visibilité et des pages publiques créées (ADR 0007, aucun script tiers)
- **Date de lecture** : fixée en phase 2, avant le code

## 6. Critère d'abandon

- **Seuil** (proposé) : moins de 3 % des actifs exposés à la date de lecture, lots C à E retirés ; le lot A reste
- **Ce que le retrait emporte** : routes Profil et Activité, tables et colonnes de visibilité, vue ou RPC publique, traductions, gardes, cette section des docs
- **Qui décide** : Axel

## Décision et suite
