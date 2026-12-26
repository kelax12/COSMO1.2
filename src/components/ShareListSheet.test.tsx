// @vitest-environment jsdom
// L'en-tête de la feuille suit la langue de l'application.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { renderApp, fakeAuth } from '@/test/org-ui-harness';
import { translate } from '@/i18n/translate';
import fr from '@/locales/fr/tasks.json';
import en from '@/locales/en/tasks.json';
import hr from '@/locales/hr/tasks.json';

// Les vrais catalogues et la vraie traduction : `t` ne connaît pas les pluriels, `tp` si.
const lang = vi.hoisted(() => ({ locale: 'fr' as 'fr' | 'en' | 'hr', dict: {} as never }));
vi.mock('@/i18n/useT', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/useT')>()),
  useT: () => {
    const base = () => ({ catalog: lang.dict, fallbackCatalog: lang.dict, locale: lang.locale });
    return {
      t: (key: string, vars?: Record<string, string | number>) => translate(key, { ...base(), vars }),
      tp: (key: string, count: number) => translate(key, { ...base(), count }),
    };
  },
}));

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => fakeAuth(),
}));

import ShareListSheet from './ShareListSheet';

const list = { id: 'l1', name: 'Courses', color: 'blue', taskIds: [] } as never;
afterEach(cleanup);

describe('ShareListSheet, en-tête', () => {
  it.each([
    ['fr', fr, 'Partager « Courses »', '0 tâche · choisis un ami'],
    ['en', en, 'Share “Courses”', '0 tasks · choose a friend'],
    ['hr', hr, 'Podijeli „Courses”', '0 zadataka · odaberi prijatelja'],
  ] as const)(
    '%s : titre et nombre de tâches traduits', async (locale, dict, title, subtitle) => {
      lang.locale = locale;
      lang.dict = dict as never;
      renderApp(<ShareListSheet list={list} tasks={[]} onClose={() => {}} />);
      expect(await screen.findByRole('heading', { name: title })).toBeTruthy();
      expect(screen.getByText(subtitle)).toBeTruthy();
    });
});
