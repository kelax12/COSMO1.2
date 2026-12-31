// Appui long ou « … », et tâches d'entreprise : hors du poids de la page Agenda.
import React, { Suspense } from 'react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';

const TaskContextMenuLazy = lazyWithRetry(() => import('./TaskContextMenu'), ['agenda']);
const TeamTaskCardLazy = lazyWithRetry(() => import('./TeamTaskCard'), ['agenda']);

export function TaskContextMenu(props: React.ComponentProps<typeof TaskContextMenuLazy>) {
  return <Suspense fallback={null}><TaskContextMenuLazy {...props} /></Suspense>;
}

/** L'attente garde la hauteur d'une carte : la liste ne saute pas. */
export function TeamTaskCard(props: React.ComponentProps<typeof TeamTaskCardLazy>) {
  return <Suspense fallback={<div className="h-16" />}><TeamTaskCardLazy {...props} /></Suspense>;
}
