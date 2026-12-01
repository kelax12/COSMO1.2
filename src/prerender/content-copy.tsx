// Rendu SERVEUR des pages de contenu, lu par `prerender/` au build.
//
// 🔴 POURQUOI (AM-2 de docs/PERFORMANCE.md). Les pages de contenu
// (blog, articles, `/pour-*`, à-propos, pages légales, guide) peignaient un
// spinner jusqu'au premier rendu de React : toute l'application devait arriver
// avant la première phrase, et Lighthouse mobile mesurait leur LCP entre 4,5 et
// 5,6 s. Le texte SEO brut, peint à la place, était plus rapide mais ne
// ressemblait pas à la page (arbitrage).
//
// Ici, la page est rendue par ses PROPRES composants, avec la même locale et les
// mêmes catalogues que dans le navigateur. `prerender/` pose ce balisage dans
// `#lp-hero`, le calque de la home, avec la CSS buildée qui lui revient : la
// page est peinte dès la première image, puis React la relève à l'identique
// (`PublicPageWithSuspense`, dans `App.tsx`), sans saut.
//
// ❌ Ne rien importer ici qui touche au navigateur au chargement du module : ce
// fichier est évalué par Node (`ssrLoadModule` de Vite), sans `window`.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ensureNamespaces, type Namespace } from '@/i18n/catalog';
import { loadDateLocale } from '@/i18n/format';
import { loadContentLocale } from '@/content/load-locale.mjs';
import { localeStore } from '@/i18n/store';
import { DEFAULT_LOCALE, type Locale } from '@/i18n/locale';
import { PrerenderCopyContext } from '@/lib/prerender-copy-context';
import { routeSlug } from '@/i18n/routes';
import AProposPage from '@/pages/AProposPage';
import BlogArticlePage from '@/pages/BlogArticlePage';
import BlogIndexPage from '@/pages/BlogIndexPage';
import TemplatesIndexPage from '@/pages/TemplatesIndexPage';
import EisenhowerToolPage from '@/pages/EisenhowerToolPage';
import OkrGeneratorPage from '@/pages/OkrGeneratorPage';
import HabitTrackerToolPage from '@/pages/tools/HabitTrackerToolPage';
import TodoListToolPage from '@/pages/tools/TodoListToolPage';
import WeeklyPlannerToolPage from '@/pages/tools/WeeklyPlannerToolPage';
import PomodoroToolPage from '@/pages/tools/PomodoroToolPage';
import CGUPage from '@/pages/CGUPage';
import GuidePage from '@/pages/GuidePage';
import MentionsLegalesPage from '@/pages/MentionsLegalesPage';
import PolitiqueConfidentialitePage from '@/pages/PolitiqueConfidentialitePage';
import UseCasePage from '@/pages/UseCasePage';

/**
 * Les namespaces de chaque page, MÊMES listes que ses `lazyWithRetry` d'App.tsx.
 * Un catalogue absent ici rendrait la clé brute dans la copie.
 */
const PAGES: Record<string, { namespaces: readonly Namespace[]; element: React.ReactElement; path: (locale: Locale) => string }> = {
  guide: { namespaces: ['guide', 'seo'], element: <GuidePage />, path: () => 'guide' },
  blog: { namespaces: ['landing', 'seo'], element: <BlogIndexPage />, path: () => 'blog' },
  templates: { namespaces: ['landing', 'seo'], element: <TemplatesIndexPage />, path: (l) => routeSlug('templates', l) },
  habitTrackerTool: { namespaces: ['landing', 'seo', 'overlays', 'tools'], element: <HabitTrackerToolPage />, path: (l) => routeSlug('habitTrackerTool', l) },
  todoListTool: { namespaces: ['landing', 'seo', 'overlays', 'tools'], element: <TodoListToolPage />, path: (l) => routeSlug('todoListTool', l) },
  weeklyPlannerTool: { namespaces: ['landing', 'seo', 'overlays', 'tools'], element: <WeeklyPlannerToolPage />, path: (l) => routeSlug('weeklyPlannerTool', l) },
  pomodoroTool: { namespaces: ['landing', 'seo', 'overlays', 'tools'], element: <PomodoroToolPage />, path: (l) => routeSlug('pomodoroTool', l) },
  okrGeneratorTool: { namespaces: ['landing', 'seo', 'overlays', 'tools'], element: <OkrGeneratorPage />, path: (l) => routeSlug('okrGeneratorTool', l) },
  eisenhowerTool: { namespaces: ['landing', 'seo', 'overlays', 'tools'], element: <EisenhowerToolPage />, path: (l) => routeSlug('eisenhowerTool', l) },
  article: { namespaces: ['landing', 'seo'], element: <BlogArticlePage />, path: () => 'blog/:slug' },
  about: { namespaces: ['landing', 'seo'], element: <AProposPage />, path: (l) => routeSlug('about', l) },
  freelancers: { namespaces: ['landing', 'seo'], element: <UseCasePage />, path: (l) => routeSlug('freelancers', l) },
  students: { namespaces: ['landing', 'seo'], element: <UseCasePage />, path: (l) => routeSlug('students', l) },
  managers: { namespaces: ['landing', 'seo'], element: <UseCasePage />, path: (l) => routeSlug('managers', l) },
  teams: { namespaces: ['landing', 'seo'], element: <UseCasePage />, path: (l) => routeSlug('teams', l) },
  legalNotice: { namespaces: ['legal', 'seo'], element: <MentionsLegalesPage />, path: (l) => routeSlug('legalNotice', l) },
  privacy: { namespaces: ['legal', 'legalPrivacy', 'seo'], element: <PolitiqueConfidentialitePage />, path: (l) => routeSlug('privacy', l) },
  terms: { namespaces: ['legal', 'legalTerms', 'seo'], element: <CGUPage />, path: (l) => routeSlug('terms', l) },
};

/**
 * Le balisage de la page `page`, servie à `url` (chemin SANS préfixe de
 * locale, `/blog/methode-okr-exemples`), dans `locale`.
 */
export async function renderContentCopy(page: string, url: string, locale: Locale): Promise<string> {
  const def = PAGES[page];
  if (!def) throw new Error(`content-copy: page inconnue « ${page} »`);
  localeStore.setLocale(locale, { persist: false });
  await Promise.all([ensureNamespaces(def.namespaces, locale), loadDateLocale(locale), loadContentLocale(locale)]);
  const basename = locale === DEFAULT_LOCALE ? '/' : `/${locale}`;
  const entry = basename === '/' ? url : `${basename}${url}`;
  return renderToStaticMarkup(
    <PrerenderCopyContext.Provider value>
      <MemoryRouter basename={basename} initialEntries={[entry]}>
        <Routes>
          <Route path={def.path(locale)} element={def.element} />
        </Routes>
      </MemoryRouter>
    </PrerenderCopyContext.Provider>
  );
}
