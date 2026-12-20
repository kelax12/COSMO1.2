# ADR 0023 · FullCalendar 7, thème Classic et classes `cosmo-fc-*`

- **Statut** : acceptée
- **Date** : 2026-12-20 (remplace [0016](./0016-fullcalendar-6-tant-que-l-agenda-n-est-pas-reecrit.md))

## Contexte

Axel a demandé la migration de l'agenda vers FullCalendar 7, à rendu et comportement inchangés.
La 7 n'émet plus aucune classe `fc-*` stable (noms hachés `fc-classic-*`), n'embarque plus de CSS,
range `core`, `daygrid`, `timegrid` et `interaction` sous `@fullcalendar/react/*`, exige le pair
`temporal-polyfill` et renomme des options (`slotLabel*` → `slotHeader*`, `eventClassNames` →
`eventClass`, `backgroundColor` / `borderColor` / `textColor` → `color` / `contrastColor`,
`updateSize()` supprimé). Le guide de l'éditeur fait choisir, sous Tailwind 3, entre du CSS brut
et l'attente de Tailwind 4 ([ADR 0019](./0019-tailwind-3-tant-que-le-css-maison-n-est-pas-repris.md)).

## Décision

- **Thème Classic** de l'éditeur (`@fullcalendar/react/themes/classic` + `skeleton.css`), sans fork.
- **CSS brut, Tailwind 3 conservé.** Chaque partie stylée reçoit une classe `cosmo-fc-*` par les
  options `*Class` de la 7, réunies dans `src/lib/fullcalendar-theme.ts` (`COSMO_CALENDAR_SKIN`,
  `cosmoEventClass`). Les couleurs passent par les variables `--fc-classic-*`, posées sur
  `.cosmo-fc` (`scopeClass`). Règles : `src/index.css` § FullCalendar et `mobileCalendarStyles`.
- **Locales fr, es, hr importées une par une** (l'anglais est intégré) : `locales-all` coûte
  ~10 kB gzip en 7.
- Les DOM lus par le code (glisser-tenir, défileurs focalisables, tutoriel, e2e) visent les classes
  `cosmo-fc-*` et les attributs `data-date` / `data-time`, jamais une classe de FullCalendar.

## Conséquences

- **Positives.** Version suivie par l'éditeur ; `vendor-calendar` passe de 83 à 82,1 ko gzip
  (plafond 89,5 ko inchangé), polyfill compris. Le CSS du thème (4,2 ko gzip) est un fichier
  chargé avec l'agenda, la 6 l'injectait en JS.
- **Négatives.** Le rendu tient par des valeurs recalées à la main sur la 6 (`slotMinHeight` 26,5
  bureau / 26 mobile, interligne des heures, en-têtes) : un changement du thème Classic peut les
  déplacer. Au toucher, la 7 laisse un `:hover` collé après un tap : les survols sont sous
  `@media (hover: hover)`.
- **Écart assumé.** En vue Mois de bureau, l'en-tête de colonne affiche la date de la première
  semaine de la grille (la 6 affichait celle d'une autre semaine) : artefact de `dayHeaderFormat`
  avec le jour, pas une régression.
- **À ne pas faire.** ❌ Cibler une classe `fc-*` ou `fc-classic-*` (CSS, `querySelector`, e2e).
  ❌ Remettre `locales-all`. ❌ Poser les variables du thème dans un `@layer` (elles y perdent).
