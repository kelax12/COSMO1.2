import { useSearchParams } from 'react-router';

export const PROJECT_TABS = ['overview', 'tasks', 'planning', 'discussion'] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];

/** Onglet lu dans l'adresse ; toute autre valeur vaut la vue d'ensemble. */
export function useProjectTab() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('ptab');
  const tab: ProjectTab = PROJECT_TABS.find((x) => x === raw) ?? 'overview';
  const setTab = (next: ProjectTab) => {
    const copy = new URLSearchParams(params);
    if (next === 'overview') copy.delete('ptab');
    else copy.set('ptab', next);
    setParams(copy, { replace: true });
  };
  return { tab, setTab };
}
