# Mobile-first : patterns et conventions

**Quand lire** : en touchant `src/pages/**` ou `src/components/**` rendus sous 768 px, `src/components/mobile/**`, `src/index.css`, `src/main.tsx`, un bottom-sheet, `TaskCard`, `TaskFilter`. **Fait foi** : `src/design-system.guard.test.ts`, `src/components/mobile/mobile-primitives.test.tsx`, le code.
Notes /100 cessées (ADR 0012). Journal et audit DA : [`archive/MOBILE-journal-des-notes-2026-08-14-au-2026-12-15.md`](./archive/MOBILE-journal-des-notes-2026-08-14-au-2026-12-15.md), [`archive/MOBILE-audit-da-2026-08-14.md`](./archive/MOBILE-audit-da-2026-08-14.md), [`archive/DOC-FRONT-recits-retires-2026-11-13.md`](./archive/DOC-FRONT-recits-retires-2026-11-13.md). Règles d'animation et de modale : [`src/components/CLAUDE.md`](../src/components/CLAUDE.md).

## Breakpoint et layout

- ✅ Mobile = `< md` (768 px) ; `sm` (640 px) sépare petit mobile et phablette. `useIsMobile()` (`@/lib/hooks/use-mobile`, `window.innerWidth < 768`) seulement quand la LOGIQUE JS diverge ; sinon `md:hidden` / `md:flex`. ❌ Lire `window.innerWidth` en boucle dans le render.
- ✅ `MobileTabBar` (~64 px, mobile seulement), ordre d'Axel, le même pour tous : Accueil, Tâches, Agenda, Habitudes, Objectifs. Mêmes icônes que la barre latérale du bureau ; l'actif se dit par une pastille à la couleur du module. Fond OPAQUE (`--sheet`). ❌ Entreprise ou « Créer » en onglet.
- 🔴 Réserve de la barre d'onglets : portée par `<main>` (`src/components/Layout.tsx`). Une page n'ajoute que `pb-6` et `min-h-full`. ❌ Recompter `64px + safe-area` dans une page : le vide double. ❌ Recréer `MobileScreen` ou `ListRow` d'après une note (supprimés).
- ✅ `min-h-[100dvh]` sur les wrappers de page et `h-[100dvh]` pour un plein écran ; ❌ `min-h-screen` / `100vh` (Safari iOS rogne).
- ✅ Toast : au-dessus de la barre d'onglets (`ThemedToaster`, `App.tsx`). ❌ En haut : il couvre la loupe, le tri et l'avatar.
- ✅ Agenda, appui maintenu : ouvre `EventModal` prérempli du créneau (une heure), la MÊME fiche que « Créer ». ❌ Une fiche réduite sur téléphone (décision d'Axel) ; `QuickEventCard` est la carte d'ordinateur.
- ✅ « Créer » = le « + » en haut à droite des cinq pages (`CreateButton`, évènement `OPEN_MOBILE_CREATE`, feuille `MobileCreateSheet` montée par `MobileTabBar`) : Tâche, Événement, Habitude, Objectif. Seule entrée de création sur mobile. Déjà sur la page : évènement `open-task-create` / `open-agenda-create`, que la page acquitte par `preventDefault` (sans réponse : `openCreate`) ; ailleurs, la fiche de tâche s'ouvre sur place, `navigate(…, { state: { openCreate: true } })` pour le reste. ❌ Un bouton flottant. ⚠️ Pages gardées montées : un sélecteur e2e sur `create-tab` filtre `visible`.
- ✅ Le menu s'ouvre par l'AVATAR, en haut à gauche (`AvatarMenuButton`, évènement `OPEN_MOBILE_MENU`) : Paramètres (l'en-tête au nom du compte), Entreprise et Statistiques (dalles), boîte de réception, compte. ❌ Y remettre Habitudes, Objectifs ou une ligne Paramètres (décision d'Axel). L'avatar porte le nombre de « À décider », ou un point pour du nouveau (`menu-signal.store.ts`, écrit par `MobileTabBar`) : sans lui, rien ne le dirait plus. Statistiques et Paramètres portent `leading={<BackButton />}`.
- ✅ Agenda : glisser la grille de côté change de jour, de deux jours ou de mois (`useSwipePeriod`, `swipe-period.ts`). 🔴 Un doigt posé plus de 230 ms tient un événement ou un créneau : jamais un changement de jour. Le bandeau et les flèches du mois restent le chemin sans geste.
- ✅ Tutoriels : quand une page rend deux en-têtes (`md:hidden` + `hidden md:flex`), `findTarget` (`src/components/tutorial/page-tutorial-helpers.ts`) renvoie le premier élément VISIBLE (rect non nul).
- ❌ Faire diverger mobile et desktop dans un composant sans `md:hidden` / `md:flex` / `useIsMobile()`.
- ✅ Thèmes : [`UI-PATTERNS.md`](./UI-PATTERNS.md) § Thèmes. Sur mobile, un visiteur sans choix démarre en `gris`, posé avant le premier paint (`src/main.tsx`). Test : `src/lib/theme.test.ts`.

## Design system mobile

Tout est adossé à des TOKENS (`src/index.css` `:root`, utilitaires dans `tailwind.config.js`).

| Utilitaire | Token | Taille | Usage |
|---|---|---|---|
| `text-hero` | | 44 px | le chiffre d'un écran (accueil, habitudes, statistiques), un seul par page |
| `text-display` | `--t-display` | 28 px | titre de page (`MobileHeader`) |
| `text-title` | `--t-title` | 22 px (20 dans `.m-page`) | titre de section (`SectionTitle`) |
| `text-headline` | `--t-headline` | 17 px | titre de carte, header compacté |
| `text-body` | `--t-body` | 15 px (16 dans `.m-page`) | texte courant, titre de ligne |
| `text-label` | `--t-label` | 13 px | labels, boutons, chips |
| `text-caption` | `--t-caption` | 11 px | meta, badges, labels de tab bar |

| Utilitaire | Token | Valeur |
|---|---|---|
| `p-gutter` / `gap-gutter` | `--gutter` | 16 px, gouttière unique |
| `gap-row` / `gap-section` | `--gap-row` / `--gap-section` | 12 px / 28 px |
| `rounded-row` / `rounded-card` / `rounded-sheet` | `--r-row` / `--r-card` / `--r-sheet` | 12 / 16 / 20 px |
| `min-h-touch` / `min-w-touch` | `--touch-min` | 44 px (WCAG 2.5.5) |

- ❌ `text-[Npx]` sur du mobile ; ❌ un 8ᵉ cran. L'échelle est FERMÉE à 7 crans ; 11 px est le plancher absolu et `design-system.guard.test.ts` plafonne le stock de `text-[Npx]` (budget qui ne fait que baisser).
- ✅ **Pleine couleur** (maquettes 392 à 399) : chaque écran principal prend la couleur de son module, posée UNE fois par `data-tone` sur la coque (`src/components/layout/page-tone.ts`, jetons `--tone*` dans `src/components/layout/pleine-couleur.css`, chargé avec `Layout` : ❌ dans `src/index.css`, il partirait sur les pages publiques). Accueil lavande, Tâches bleu, Agenda rouge, Habitudes jaune, Objectifs vert, Statistiques violet, Entreprise encre. Un écran = `.m-page`, un bloc de tête `.m-on-tone` (aplat), puis une feuille `.m-sheet`. Ces deux classes redéfinissent les jetons `--color-*` : ❌ une couleur de module en dur dans un composant. `.m-paper` = papier posé sur l'aplat.
- ✅ Fenêtres : elles se montent dans `<body>`, qui porte aussi `data-tone` (`usePageTone`) ; actions, titres et arrondis suivent l'écran. Une fiche de création ou d'édition = `data-tone` de SON module, `ToneSheetHead`, `ToneTitleField`, puis `.m-sheet.m-fiche` (lignes à plat, repérées par `data-section`, `data-row`, `data-section-label`). ⚠️ Une feuille rendue DANS un bloc `.m-on-tone` porte `.m-paper`, sinon son texte prend la couleur de l'aplat.
- ✅ Filtres et listes d'une page : sur l'aplat, sous l'en-tête (`ListsBarPlace`, `MobileOKRFilters`). Changer de liste ou de filtre remplace les lignes sans les animer (`key` de `VirtualizedTaskList`, décision d'Axel). Liste vide : « Créer une tâche » (elle y entre) et « Ajouter une tâche » (sélection), sur une ligne ; liste intelligente : créer seulement (`mobile-list.context.ts`).
- ✅ Statut et santé d'une tâche : menus déroulants (`TaskStateMenus`). ❌ Des pastilles sur téléphone (décision d'Axel).
- ✅ Catégorie : `CategorySheet` (`src/components/category/`), un seul sélecteur sur téléphone (tâche, événement, habitude, objectif, filtre d'Objectifs), monté par `CategoryTreeSelect` ou directement. Une racine = un bloc plein à sa couleur, ses descendants dedans en pastilles. Chaque bloc ajoute une sous-catégorie à n'importe quel niveau : bouton « + », ou appui maintenu (Maj+F10) sur la catégorie qui la reçoit ; `onManage` ouvre `ColorSettingsModal`. ❌ Des chevrons à déplier, ❌ un `<select>`.
- ✅ Boîte de réception : `InboxMobile`, une réponse à donner en grand puis « Ensuite » (modèle de `TaskFocusHero`) ; ordinateur : `InboxFeed`. ❌ « Tout accepter » sur une adhésion d'entreprise.
- ✅ Dépendances d'une tâche perso : ordinateur seulement (décision d'Axel) ; sur téléphone « Bloquée » s'écrit en toutes lettres.
- ✅ Accueil (maquette 400, choix d'Axel) : une section = un bloc plein, `HomeBlock` (`data-tone` du module, `.m-block`), dont le titre ouvre la page. ❌ Une section d'accueil en liste nue sur la feuille.
- ✅ Grands corps du bloc de tête : `.m-headline`, `.m-headline-sm`, `.m-figure`, `.m-figure-lg` (Inter, seule police de l'app, en `rem` bornés par `vw`), un seul par écran. ❌ Un texte sur aplat sous 4,5:1 (`--tone-chip` est plus foncé que l'aplat pour cela). Paramètres et Profil n'ont pas de couleur.
- ✅ `.m-page` porte aussi les crans de texte et le rayon de carte (18 px), par jetons, hors de tout `@layer` ; `.m-stats` met les `.card` communes à la forme mobile. ❌ Un dégradé de tête.
- 🔴 `cn()` (`src/lib/utils.ts`) déclare les sept tailles dans le groupe `font-size` par `extendTailwindMerge` : sans cela tailwind-merge les prend pour des couleurs et les SUPPRIME silencieusement si une couleur suit. ❌ Ajouter une taille custom à `tailwind.config.js` sans l'ajouter aussi là.
- ✅ Champs de saisie : `src/index.css` impose `font-size: 16px` sous 768 px (en dessous, iOS zoome au focus). ❌ `text-xs` sur un input mobile.
- ✅ Fonds en trois paliers sous 768 px (choix d'Axel ; règle d'Apple, Material 3 et Spotify) : page `--color-background` (Clair #F3F4F8, Gris #14171B), section `--color-surface`, feuille `--color-elevated` ; la profondeur se dit par le fond, jamais par l'ombre. `.card-plain-mobile` est une CARTE sous 768 px (surface, rayon `--r-card`, sans bordure ni ombre) : sections de l'accueil, widgets, `OKRCard`. Exception `.tasks-flat` (`TasksPage`) : la liste reste bord à bord, ses lignes `TaskCard` portent la surface. ⚠️ Clair : `--color-text-muted` et `--color-border-muted` ont une valeur mobile propre (contraste du texte, filets visibles aussi sur la page). ❌ Une ombre pour séparer deux paliers.
- ❌ Réintroduire dans `MobileCollapsible` (`src/components/MobileCollapsible.tsx`, Dashboard) le hack `[&>div]:rounded-t-none [&>div]:border-t-0` : corriger le widget lui-même. `.mobile-collapsible-body` reste nécessaire (masque le titre dupliqué du widget).
- ✅ Exceptions documentées, à ne pas « corriger » : `HabitHeatmap` (labels 8-9 px dans des cellules de 13-20 px, une grille de 26 semaines doit tenir à 393 px) ; toggle iOS de `SettingsPage` (`w-[51px] h-[31px]`, seule occurrence, pas de `Toggle` partagé) ; rayons de `DashboardBarChart.tsx` (`rounded-[2px]`, `rounded-t-[3px]`, derrière `SHOW_REPARTITION_CHART=false`).
- ⚠️ `mobileCalendarStyles` (`src/pages/agenda/MobileAgenda.tsx`, bloc `<style>` brut sur les classes `cosmo-fc-*`, ADR 0023) échappe au garde-fou (pas la syntaxe `text-[Npx]`) : toute valeur de taille s'y aligne à la main sur l'échelle (`.cosmo-fc-slot-header-inner` à 12 px).

### Primitives (`src/components/mobile/`)

| Primitive | Rôle |
|---|---|
| `MobileHeader` | avatar ou retour, grand titre qui se compacte au scroll, actions. Collant : son parent doit avoir la hauteur de la page (`max-md:contents` sinon) |
| `SectionTitle` | titre de section 20 px, avec une action éventuelle |
| `CheckDot` | coche ronde, anneau gris au repos, coloré seulement dans « En retard » et « Aujourd'hui » (`--check-ring`, décision d'Axel), pleine à la couleur du module une fois cochée ; à poser dans un bouton de 44 px |
| `FilterChip` | pilule de filtre |
| `ProgressTrack` | barre d'avancement de 6 px, le chiffre s'écrit à côté |
| `SectionHeader` | libellé de groupe discret + compte + action |
| `Segmented` | contrôle segmenté (boutons radio, segment actif en couleur inversée) |
| `TouchTarget` | bouton-icône dont la zone tactile fait réellement 44×44 px |
| `BottomSheet` | feuille bas-d'écran mobile / dialogue centré desktop (`sm:`), drag-to-dismiss ; réutilisée par toute nouvelle feuille à 2 choix ou plus |
| `mobile-motion.ts` | courbes partagées (`SHEET_SPRING`…), `haptic()` (Android `vibrate`, iPhone par `<input switch>` iOS 18, dans un geste seulement), `prefersReducedMotion()`, `useSheetMotion()`, `useSheetDrag()`, `useRecedeWhileOpen()` (l'écran recule derrière une feuille PORTALISÉE) |
| `RollingNumber` | chiffres qui roulent quand la valeur change ; rendu brut sur desktop et sous mouvement réduit |
| `usePullToRefresh` | tirer pour rafraîchir sur le `<main>` mobile (`useMobileMain`, Layout), relance les requêtes actives ; pas sur l'agenda |

- ✅ Transitions de page mobiles : `navigateWithTransition` / `markViewTransition` / `openWithHero` (`src/lib/view-nav.ts`) posent `html[data-vt]` ; le mouvement est en CSS sous 768 px (`src/index.css`, bloc design mobile). Sans View Transitions API ou en mouvement réduit : navigation simple.
- ✅ Palier de surface `--color-elevated` pour les feuilles mobiles (fond, carte, feuille), sans ombre.
- ⚠️ Retour tactile global : `scale` (pas `transform`) à l'appui sous 768 px, sauf rangées `w-full` et `data-press="none"`.

- ✅ Composer ces briques plutôt que redessiner un en-tête, une ligne ou un contrôle segmenté.
- ⚠️ Le hook `useBottomSheet` (`src/hooks/use-bottom-sheet.ts`, drag-to-dismiss) précède la primitive et sert encore quelques feuilles maison : ❌ fusionner les deux implémentations sans passage dédié.

## Chips de filtre : pattern Spotify

- ✅ Sur téléphone, toute pilule de filtre passe par `FilterChip` : pilule pleine sans contour, `--color-chip-bg` au repos, couleurs INVERSÉES (texte et fond) quand elle est active, 36 px de haut sur une cible de 44.
- ✅ Sur ordinateur, les pilules gardent `border-2` : `--color-chip-outline` au repos, `--color-accent-solid` ou la couleur de la catégorie quand elles sont actives.
- ✅ Une chip de catégorie ou de liste garde sa pastille de couleur (~8-10 px) avant le nom : c'est une information.
- ❌ État inactif en `border-[rgb(var(--color-border))]` + fond transparent (contraste dépendant du fond de page). ❌ Bordure visible sur l'état ACTIF, y compris une couleur sémantique ad hoc (chip « Aujourd'hui » de `TaskListsBar`).
- ✅ Ne s'applique PAS aux contrôles segmentés (un conteneur bordé, boutons sans bordure : `TaskQuickFilters` « Tout/Perso/Entreprise », sélecteur de vue d'`HabitsPage`), ni à un bouton d'action « ajouter » à bordure pointillée (`+ Nouvelle liste`).
- ✅ Migrés : `TaskQuickFilters`, `TaskListsBar`, `CategoryFilterBar` (OKR perso et équipe), `OKRCategoryPicker`, `TeamCategoryPicker`. Tout nouveau filtre réutilise ce pattern.

## FullCalendar au doigt

- 🔴 Les deux calendriers posent `selectLongPressDelay={250}` : au toucher, `select` n'est émis qu'après 250 ms d'appui MAINTENU ; le tap court ne produit rien. Un tap se branche sur `dateClick` (part au doigt et à la souris). À la souris les deux rappels partent sur le même clic : la bascule Mois → Jour a besoin d'un miroir SYNCHRONE du mode de vue (une ref, pas l'état React). Câblage : `src/pages/agenda/useAgendaMobileView.ts`, témoin à côté.
- ❌ Valider un geste tactile à la souris ou dans une fenêtre étroite : événements `Touch`.
- ❌ Animer cette bascule par une `key` sur le conteneur (remonte `<FullCalendar>`, alors que la bascule s'appuie sur `api.changeView` pour ne PAS démonter) : `useAnimationControls`, aucune clé de transform sous `prefers-reduced-motion`.

## Modals : bottom-sheet

Tous les modals tâche (`TaskModal`, `AddToListModal`, `EventModal`, `ColorSettingsModal`, confirms de suppression) suivent ce squelette :

```tsx
<motion.div
  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
  className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
  onClick={onClose}
>
  <motion.div
    initial={{ y: '100%', opacity: 0 }}
    animate={{ y: 0, opacity: 1 }}
    exit={{ y: '100%', opacity: 0 }}
    transition={{ type: 'spring', damping: 28, stiffness: 280 }}
    onClick={(e) => e.stopPropagation()}
    className="w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl shadow-2xl flex flex-col max-h-[92vh]"
    style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
  >
    <div className="sm:hidden flex justify-center pt-2 pb-1">
      <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
    </div>
    <div className="px-4 sm:px-6 py-3 sm:py-4 border-b shrink-0">…</div>
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">…</div>
    <div className="px-4 pt-3 pb-3 border-t shrink-0 flex flex-col-reverse sm:flex-row gap-2">…</div>
  </motion.div>
</motion.div>
```

- ✅ Échap + clic backdrop + verrouillage `body.overflow` ; header et footer sticky, le body scrolle seul ; boutons du footer empilés sur mobile (`flex-col-reverse`), inline sur desktop ; touch targets ≥ 44×44 ; `env(safe-area-inset-bottom)` partout. Piège de focus et Échap : `useModalA11y` ([`src/components/CLAUDE.md`](../src/components/CLAUDE.md)).
- ❌ Un modal centré avec marge sur mobile : toujours bottom-sheet.
- ✅ `TaskModal` est plein écran sur mobile (override des classes shadcn `Dialog` : `top-0 left-0 translate-x-0 translate-y-0 max-w-none w-full h-[100dvh] sm:rounded-2xl sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:max-w-2xl`).
- ✅ `src/components/task-modal/` : `TaskModalMobileBody.tsx` est entièrement piloté par props (`MobileBodyProps`), avec `primitives.tsx` (`Cell`, `SectionCard`…) et `constants.ts` (`PRIORITY_OPTIONS`, `priorityColor`). ❌ Les refusionner.
- ✅ Audit §3 (cité dans le code sous « docs/MOBILE.md §3 ») : une poignée de glissement qui ne fait rien n'a pas sa place sur un formulaire, elle y est retirée ; le geste se garde pour les feuilles qui se ferment au glissement.

## Liste de tâches mobile (`src/components/task-table/`)

- ✅ `MobileTaskView` groupe par échéance (En retard, Aujourd'hui, jours de la semaine, Plus tard, Sans date : `mobile-sections.ts`), quel que soit le tri, qui reste vrai DANS chaque groupe ; les listes de tâches faites et l'archive restent plates. « Tout replanifier » vit dans le titre « En retard ».
- ✅ Tête d'affiche (`TaskFocusHero`, `pickFocusTask`) : la plus en retard, puis le jour le plus proche, puis la priorité, quel que soit le tri de la liste. La liste ne la répète pas (`FocusTaskContext`). Absente dès qu'on cherche, filtre, sélectionne ou lit les terminées (`useFocusTask`).
- ✅ `TaskCard` : ligne d'un bloc de jour teinté (`.m-day`, `dayBlock` : retard rouge, aujourd'hui plus soutenu, la suite pâle), titre en Inter (❌ Albert Sans hors de la landing, refusé par Axel). La liste est plate pour le virtualiseur, chaque ligne porte son morceau de bloc. ❌ Une liste blanche à filets gris : elle ne tenait pas à côté de l'aplat (retour d'Axel). Coche (`CheckDot` ; ❌ une couleur de catégorie ou de priorité sur la coche, décision d'Axel, tâches comme habitudes), titre sur deux lignes au plus, méta `retard ou date · catégorie · durée`, puis « ⋯ » qui ouvre `TaskActionsSheet`. ❌ La priorité sur la ligne (décision d'Axel) : elle se lit dans la fiche.
- ✅ Raccourcis en plus du « ⋯ », jamais à sa place : appui long (500 ms) ou `contextmenu` / `Shift+F10`, glissé à gauche > 80 px (feuille d'actions), glissé à droite > 80 px (`completed`).
- ❌ Une action (validation, suppression) accessible QUE par glissement : toujours un repli visible.
- ✅ `<TaskCard>` est enveloppé dans `md:hidden`, la `<table>` desktop dans `hidden md:block`. ❌ Modifier l'un sans vérifier l'autre.
- ✅ Une rangée de pastilles défilante fait 64 px de haut au doigt (`SCROLL_ROW`, `mobile/tap-area.ts`), sans déplacer ses voisines ; `usePullToRefresh` lui laisse tout geste de côté.
- ❌ Un `Reorder.Group` / `drag` Framer Motion sur une barre `overflow-x-auto` mobile sans `drag={isEditing || isMobile ? false : 'x'}` (le drag horizontal capture le swipe de scroll ; vaut pour la barre de chips des listes).

## `TaskFilter` mobile et recherche (`MobileTaskSearch`)

- ✅ Sur téléphone, recherche et tri sont deux icônes de l'en-tête (`TasksHeader`) : `openTaskSearch`, `MobileSortButton` (feuille : cinq critères et le sens ; ni l'un ni l'autre ne referme, changer de critère remet le sens en croissant). ❌ Tableau, calendrier des échéances et légende des couleurs sur téléphone (décision d'Axel) : `useTasksView` y rend toujours « liste ». La rangée haute de `TaskFilter` est `hidden md:flex`.
- ✅ `MobileTaskSearch` (`md:hidden`, `role="search"`) n'est pas une modale : le champ colle en haut de la page, les résultats défilent dessous. Champ vide : filtres rapides et listes. Sortie : « Annuler » ou Échap ; Entrée replie le clavier et garde les résultats.
- ❌ Compter sur `focus:ring-*` ou `border-0` pour désarmer l'anneau d'un champ : `index.css` impose à tout `input` bordure 1 px et, au focus, bordure + halo d'accent en `!important`. Échappatoire : `no-input-chrome`, qui force aussi `border-radius: 0` : un champ arrondi est TRANSPARENT dans un conteneur qui porte la forme et le fond.
- ✅ La carte « Tâches en cours » (légende des catégories) est masquée sous 768 px.
- 🔴 Pendant la recherche, tout ce qui est AU-DESSUS de la première tâche s'efface (en-tête et compteurs, barre des listes, tri, pilules de filtre actif). État : `pages/tasks/search-open.store.ts`. ⚠️ La classe de retour rend à chaque bloc son affichage naturel (`md:flex` pour une rangée `flex`, `md:block` sinon) : l'état d'ouverture survit à un élargissement de fenêtre.
- 🔴 Taper la loupe doit LEVER le clavier : sur iOS `focus()` doit être appelé PENDANT la tâche du geste, donc `flushSync` puis `focus()` dans le gestionnaire (`openTaskSearch`).
- ❌ Dupliquer l'état du filtre rapide : `quick-filter.store.ts` (`useSyncExternalStore`), lu ET écrit par les deux surfaces (un évènement `window` ne va que dans un sens).
- 🔴 `ActiveQuickFilterChip`, au-dessus de la liste, est le SEUL moyen de retirer un filtre rapide sur mobile (la rangée de pastilles est `hidden md:flex`).
- ⚠️ Une seule surface s'ancre au-dessus de la barre d'onglets : la barre d'actions groupées (`safe + 84px`).
- ⚠️ `#search-tasks-main` (raccourci « / ») reste le champ desktop.
- ✅ Bouton « Filtres » caché sur mobile (`hidden sm:inline-flex`) ; label de tri compacté (`hidden sm:inline` « Trier par : » / `sm:hidden` « Tri : »).

## `DeadlineCalendar` mobile

✅ Vue **agenda** (liste verticale par jour) UNIQUEMENT : boutons Sem./Mois et toggle « Agenda » masqués (`hidden sm:flex`, `hidden sm:inline-flex`), `useEffect` force `currentView = 'agenda'` quand `isMobile`, bouton « Aujourd'hui ».

## Composants touchés par les conventions mobile

| Composant | Particularité |
|---|---|
| `TasksPage.tsx` | H1 réduit (`text-lg sm:text-3xl`), calendrier inline, padding-bottom safe-area |
| `TaskModal.tsx` | plein écran, une colonne, Supprimer en icône, pas de « Marquer complétée » |
| `AddToListModal.tsx`, `EventModal.tsx`, `ColorSettingsModal.tsx` | pattern bottom-sheet |

## iOS Safari : fetches parallèles (`src/main.tsx`)

Bug WebKit ([#171501](https://bugs.webkit.org/show_bug.cgi?id=171501), [supabase-js #684](https://github.com/supabase/supabase-js/issues/684)) : plusieurs fetches cross-origin en parallèle avant que HTTP/2 soit stabilisé, le 1er stream passe, les suivants sont rejetés (`TypeError: Load failed`). Symptôme : `/tasks` ou `/habits` plante après ~8 s sur iOS Safari seulement, « Impossible de charger les tâches », aucune requête Supabase visible ; uniquement la première fois.

Obligatoire dans `src/main.tsx`, AVANT `createRoot()` :

```ts
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
if (supabaseUrl) {
  const preconnect = document.createElement('link');
  preconnect.rel = 'preconnect';
  preconnect.href = supabaseUrl;
  preconnect.crossOrigin = 'anonymous';
  document.head.appendChild(preconnect);

  fetch(`${supabaseUrl}/auth/v1/health`, { method: 'GET', mode: 'cors', credentials: 'omit' }).catch(() => {});
  fetch(`${supabaseUrl}/rest/v1/`,        { method: 'GET', mode: 'cors', credentials: 'omit' }).catch(() => {});
}
```

- ✅ Garder les DEUX fetches (un seul n'amorce qu'un pool de streams) et le `.catch(() => {})` (401, CORS sans importance).
- ❌ Retirer ces fetches (régression invisible en CI, dev, desktop). ❌ Les remplacer par `<link rel="preconnect">` seul (ne committe aucun stream). ❌ Centraliser les premières requêtes en un fetch (le bug revient dès qu'une autre est ajoutée). ❌ Lancer > 5-6 requêtes Supabase en parallèle au mount sans test sur un vrai iPhone.
- ✅ Cache complémentaire : `src/modules/auth/use-offline-cache.ts` (abonné aux événements de session d'`AuthContext`, ARC-03) persiste `tasks` et `habits` (`cosmo:qcache:{userId}:{key}`, TTL 24 h, write-through par `queryCache.subscribe`) ; `clearLocalCache(userId)` au logout et au changement d'utilisateur. ❌ Le retirer.
- ✅ `src/App.tsx` retire le retry sur `timeout` / `aborted` / `Délai` (sinon 17 s avant erreur). ❌ Le retirer.
- ✅ Debug iOS sans Mac : `?debug=1` charge Eruda (CDN), logs `[AUTH] @Xms` et `[FETCH→] /path`, zéro coût sans le paramètre.

## Tester le mobile

- ✅ DevTools responsive 375×812, 393×852, 412×915. Mode démo : 100 tâches seedées sur 12 mois (stress du rendu).
- ✅ Cibles tactiles : `document.querySelectorAll('button').forEach(b => { const r = b.getBoundingClientRect(); if (r.width < 44 || r.height < 44) console.warn(b); })` ; garde : `e2e/touch-targets.spec.ts`. ❌ Cible < 44 × 44 px sans les décisions de [`ACCESSIBILITY.md`](./ACCESSIBILITY.md) § Cibles tactiles.

### Séance sur téléphone réel (issue n° 184)

Où : `https://thecosmo.app`, mode démo, iPhone (Safari) PUIS Android (Chrome) si possible. Un défaut = une issue, sans correctif pendant la séance. Lecteur d'écran : [`AUDIT-VOICEOVER-IOS.md`](./AUDIT-VOICEOVER-IOS.md) et [`AUDIT-NVDA-WINDOWS.md`](./AUDIT-NVDA-WINDOWS.md), pas ici.

**Coque et navigation**
- [ ] Ouvrir `/` : aucun défilement horizontal, texte lisible sans zoom.
- [ ] Entrer en démo : la barre d'onglets du bas ne recouvre aucun contenu, y compris avec la barre d'adresse repliée.
- [ ] L'avatar ouvre le menu ; glisser vers le bas ou toucher le voile la ferme, le focus revient au bouton.
- [ ] Tourner en paysage puis revenir : rien ne se coupe, la feuille ouverte reste utilisable.

**Tâches**
- [ ] Onglet « Créer » puis « Tâche » : le clavier virtuel ne cache pas le champ ni le bouton d'envoi.
- [ ] Ouvrir la fiche d'une tâche : les champs bas (description, échéance) restent visibles clavier ouvert.
- [ ] Appui long sur une carte : la feuille d'actions s'ouvre ; chaque action se touche du premier coup.
- [ ] Cocher une tâche du pouce : la bonne ligne se coche, pas sa voisine.
- [ ] Choisir une date dans le sélecteur de la fiche : le calendrier COSMO s'ouvre, hors calendrier système.

**Agenda, habitudes, OKR**
- [ ] `/agenda` : toucher un créneau ouvre la saisie pré-remplie ; défilement vertical du calendrier sans ouvrir de créneau par erreur.
- [ ] Une modale d'événement ouverte : Précédent (geste ou bouton) la ferme sans quitter l'écran.
- [ ] `/habits` : cocher une habitude du jour met à jour la série sans recharger.
- [ ] `/okr` : ouvrir un objectif, ajouter une progression ; la feuille ne dépasse pas l'écran.

**Entreprise et transverse**
- [ ] `/entreprise` : les onglets de section défilent, l'onglet ouvert reste à l'écran ; une tâche d'équipe s'ouvre et se ferme sans perdre le défilement.
- [ ] Thème noir, puis sombre : aucun texte illisible sur les écrans parcourus.
- [ ] Texte système agrandi au maximum : aucun libellé de bouton tronqué.
- [ ] Réseau coupé (mode avion) puis rétabli : l'écran ne reste pas bloqué, un message le dit.
