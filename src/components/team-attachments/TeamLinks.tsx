import { Suspense } from 'react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import type { TeamLinksProps } from './TeamLinksSection';

// Différé, avec son propre catalogue : ni la page projet ni la fiche de tâche
// n'en portent le poids (`check:bundle`).
const TeamLinksSection = lazyWithRetry(() => import('./TeamLinksSection'), ['org', 'overlays', 'teamLinks']);

/** Bloc « Liens » d'un projet, ou d'une tâche si `taskId` est donné. */
const TeamLinks = (props: TeamLinksProps) => (
  <Suspense fallback={null}>
    <TeamLinksSection key={props.taskId ?? props.projectId} {...props} />
  </Suspense>
);

export default TeamLinks;
