import { useEffect } from 'react';

/** Touche « / » : focus la recherche de la page (#20, convention GitHub et Gmail). */
export function useSlashToSearch(inputId: string): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const editable = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !editable) {
        e.preventDefault();
        document.getElementById(inputId)?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inputId]);
}
