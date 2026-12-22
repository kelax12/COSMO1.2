import { useEffect, useRef } from 'react';

/** Raccourci « [ » : replie ou déplie la barre latérale montée. Inerte dans un champ. */
export function useBracketShortcut(onPress: () => void, enabled = true): void {
  const handler = useRef(onPress);
  useEffect(() => { handler.current = onPress; });
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const editable = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      if (e.key === '[' && !e.metaKey && !e.ctrlKey && !e.altKey && !editable) handler.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
