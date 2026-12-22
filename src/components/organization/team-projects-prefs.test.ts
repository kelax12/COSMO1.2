// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useProjectsUiPrefs } from './team-projects.helpers';

const KEY = 'cosmo_org_projects_ui_o';

beforeEach(() => localStorage.clear());

describe('préférences de l’onglet Projets', () => {
  it('trie par gravité et ouvre la liste sur téléphone sans rien d’enregistré', () => {
    const { result } = renderHook(() => useProjectsUiPrefs('o'));
    expect(result.current.prefs).toMatchObject({ sort: 'severity', mobileView: 'list', mobileViewChosen: false });
  });

  it('ne prend pas l’ancien défaut « récents » pour un choix', () => {
    localStorage.setItem(KEY, JSON.stringify({ sort: 'recent', view: 'timeline', viewChosen: true }));
    const { result } = renderHook(() => useProjectsUiPrefs('o'));
    expect(result.current.prefs).toMatchObject({ sort: 'severity', view: 'timeline', mobileViewChosen: false });
  });

  it('respecte un tri choisi, y compris « récents »', () => {
    localStorage.setItem(KEY, JSON.stringify({ sort: 'name' }));
    expect(renderHook(() => useProjectsUiPrefs('o')).result.current.prefs.sort).toBe('name');
    const { result } = renderHook(() => useProjectsUiPrefs('o'));
    act(() => result.current.updatePrefs({ sort: 'recent', sortChosen: true }));
    expect(renderHook(() => useProjectsUiPrefs('o')).result.current.prefs.sort).toBe('recent');
  });
});
