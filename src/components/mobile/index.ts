// Design system mobile — primitives partagées.
//
// Règle : toute nouvelle page ou liste mobile compose ces briques plutôt que
// de redessiner un en-tête / une ligne / un contrôle. Cf. docs/MOBILE.md.
//
// 🗑️ `MobileScreen` et `ListRow` ont été SUPPRIMÉS (C-10). Ils
// étaient exportés ici sans qu'un seul écran ne les monte :
// livrés, documentés, testés — jamais éprouvés. Une primitive qu'aucun écran
// réel n'a contrainte ne décrit pas un besoin, elle décrit une supposition.
//
// ❌ Ne pas les recréer « au cas où ». Si le besoin revient, ils se réécriront
// CONTRE un écran, seule façon de savoir ce qu'ils doivent porter — c'est
// exactement ce qui manquait à `MobileHeader`, qui n'a jamais fonctionné en un
// mois d'existence sur la seule page qui l'utilisait.
export { default as MobileHeader } from './MobileHeader';
export { default as SectionHeader } from './SectionHeader';
export { default as Segmented } from './Segmented';
export { default as TouchTarget } from './TouchTarget';
export { default as BottomSheet } from './BottomSheet';
export { default as CreateButton, OPEN_MOBILE_CREATE } from './CreateButton';
export { AvatarMenuButton, BackButton, OPEN_MOBILE_MENU } from './HeaderLeading';
export { default as CheckDot } from './CheckDot';
export { default as SectionTitle } from './SectionTitle';
export { default as FilterChip } from './FilterChip';
export { default as ProgressTrack } from './ProgressTrack';
export { default as RollingNumber } from './RollingNumber';
export type { SegmentedOption } from './Segmented';
export { TAP_AREA_44_Y, TAP_AREA_44, SCROLL_ROW } from './tap-area';
export {
  SHEET_SPRING,
  ITEM_TRANSITION,
  CONTROL_TRANSITION,
  FADE_TRANSITION,
  haptic,
  prefersReducedMotion,
} from './mobile-motion';
