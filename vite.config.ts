// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Écrit `dist/version.json` avec le même identifiant de build que celui compilé
// dans le bundle (`__APP_RELEASE__`). C'est le seul moyen pour un onglet resté
// ouvert de savoir qu'il exécute du code périmé : une SPA ne recharge jamais
// son bundle toute seule.
//
// POURQUOI ÇA COMPTE ICI : le 2026-08-26, 91,5 % du trafic Supabase de la
// journée venait de DEUX onglets qui exécutaient encore le bundle d'avant la
// suppression des sondes. Un correctif de performance n'atteint que ceux qui
// rouvrent l'application — et les utilisateurs les plus assidus, ceux qui ne
// ferment jamais l'onglet, sont les derniers servis et les plus coûteux.
//
// Le fichier n'est PAS servi depuis /assets : il ne doit pas hériter du
// `max-age=31536000, immutable`, sans quoi il annoncerait éternellement la
// version du jour du déploiement. Cf. l'en-tête dédié dans `vercel.json`.
const emitVersionFile = (release: string) => ({
  name: 'cosmo-emit-version',
  apply: 'build' as const,
  generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => void }) {
    this.emitFile({
      type: 'asset',
      fileName: 'version.json',
      source: JSON.stringify({ release }),
    });
  },
});

// Retire des deux locales date-fns livrées, `fr` et `en-US`, les deux parties
// qu'aucun code n'appelle : le PARSEUR (`match`) et `formatRelative`.
//
// POURQUOI : `vendor-utils` est dans le chemin critique (préchargé par
// `index.html`, donc payé par tout visiteur) et il était à 32,9 ko pour un
// plafond de 33,0 le 2026-10-22.
//   • `match` ne sert qu'à `parse()` et `isMatch()`. On ne LIT jamais une date
//     localisée : on l'écrit (`format`, `formatDistance*`) ou on lit de l'ISO
//     (`parseISO`, sans locale). Avec `buildMatchFn` et `buildMatchPatternFn`.
//   • `formatRelative` ne sert qu'à `formatRelative()` de date-fns. Le « il y a
//     2 h » du dépôt est `formatRelativeTime` (`src/i18n/format.ts`), en `Intl`.
// Ni `src/` ni react-day-picker n'appellent l'une ou l'autre.
//
// La locale garde ses deux clés, qui LÈVENT si on les appelle : un `parse()`
// ajouté un jour échoue bruyamment au premier essai, au lieu de rendre une
// `Invalid Date` silencieuse. Cliquet : `src/i18n/date-fns-no-parse.guard.test.ts`.
//
// ⚠️ Si une montée de date-fns change la forme de ces fichiers, le build
// ÉCHOUE ici plutôt que de livrer en silence la locale entière. Et si elle change
// leur NOM (date-fns 4 : `fr.js` au lieu de `fr.mjs`), le plugin ne verrait plus
// rien passer : `generateBundle` exige donc d'avoir transformé les deux.
const DATE_FNS_UNUSED_LOCALE_PARTS = ['match', 'formatRelative'] as const;
const DATE_FNS_STRIPPED_LOCALES = ['fr', 'en-US'] as const;
const stripDateFnsLocaleParsers = () => {
  const seen = new Set<string>();
  return {
  name: 'cosmo-strip-date-fns-locale-parsers',
  transform(code: string, id: string) {
    const hit = /[\\/]node_modules[\\/]date-fns[\\/]locale[\\/](fr|en-US)\.m?js$/.exec(id);
    if (!hit) return null;
    seen.add(hit[1]);
    let out = code;
    for (const part of DATE_FNS_UNUSED_LOCALE_PARTS) {
      const importLine = new RegExp(`^import \\{ ${part} \\} from "\\./(fr|en-US)/_lib/${part}\\.m?js";\\r?\\n`, 'm');
      if (!importLine.test(out) || !out.includes(`  ${part}: ${part},`)) {
        throw new Error(`cosmo-strip-date-fns-locale-parsers : forme inattendue de ${id} (${part}), plugin à revoir`);
      }
      out = out.replace(importLine, `const ${part} = COSMO_RETIRE;\n`);
    }
    const stub =
      'const COSMO_RETIRE = new Proxy(() => {}, { get: () => COSMO_RETIRE, apply: () => {' +
      ' throw new Error("COSMO : parse() et formatRelative() de date-fns retirés du bundle, cf. vite.config.ts"); } });\n';
    return { code: stub + out, map: null };
  },
  generateBundle() {
    const missing = DATE_FNS_STRIPPED_LOCALES.filter((l) => !seen.has(l));
    if (missing.length > 0) {
      throw new Error(`cosmo-strip-date-fns-locale-parsers : locale(s) jamais transformée(s) : ${missing.join(', ')}. Nom de fichier changé par une montée de date-fns ? Plugin à revoir.`);
    }
  },
  };
};

// Locales date-fns chargées par `import()` dans `DATE_LOCALE_LOADERS`
// (src/i18n/format.ts) : hors de `vendor-utils`, chacune dans son chunk.
const LAZY_DATE_FNS_LOCALE = /node_modules\/date-fns\/locale\/(en-US|hr)[/.]/;

const APP_RELEASE = (process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7) || 'dev';

export default defineConfig(({ mode }) => ({
  plugins: [react(), emitVersionFile(APP_RELEASE), stripDateFnsLocaleParsers()],
  // Release injecté au build pour Sentry (observabilité). Vercel expose
  // VERCEL_GIT_COMMIT_SHA ; fallback 'dev' en local. Statique → tree-shaké.
  define: {
    // ⚠️ MÊME valeur que celle écrite dans `version.json` par le plugin
    // ci-dessus : c'est la comparaison des deux qui détecte un onglet périmé.
    // Deux sources distinctes ne se compareraient jamais qu'à elles-mêmes.
    __APP_RELEASE__: JSON.stringify(APP_RELEASE),
  },
  server: {
    // Bind to all interfaces only when explicitly requested (mobile testing).
    // Otherwise loopback to keep the dev server off shared networks. Faille N10.
    host: process.env.VITE_HOST_ALL === 'true' ? '0.0.0.0' : 'localhost',
    port: 3000,
    strictPort: true,
    // Replaces `allowedHosts: true` (DNS-rebinding bypass). Add hostnames
    // here when developing on a LAN, e.g. ['my-laptop.local'].
    allowedHosts: ['localhost', '127.0.0.1'],
  },
  resolve: {
    // ⚠️ L'ORDRE COMPTE : Vite essaie les alias dans l'ordre déclaré, et
    // `@/modules/billing/premium-config` doit être vu AVANT le `@` générique.
    alias: [
      // ─── Le drapeau de facturation, retourné pour le SEUL mode e2e-stub ───
      //
      // 🔴 POURQUOI CE DÉTOUR PLUTÔT QU'UNE VARIABLE D'ENVIRONNEMENT.
      //
      // `ENTERPRISE_BILLING_ENFORCED` vaut `false`, et la règle écrite du dépôt
      // est que « le flag est la SEULE condition, jamais “actif si les variables
      // d'environnement existent” » : on doit pouvoir dire d'un coup d'œil si le
      // produit facture. Faire dériver le drapeau d'un `import.meta.env` casserait
      // exactement ça, et pour de bon — dans le produit livré, pas seulement ici.
      //
      // Conséquence : le bouton « Résilier et être remboursé » n'est monté NULLE
      // PART dans l'app servie, donc aucun parcours de bout en bout ne pouvait le
      // cliquer. C-27 exige pourtant que C-65, qui touche à de l'argent, ne parte
      // pas sans son parcours. On substitue donc le MODULE ENTIER, dans le seul
      // mode `e2e-stub`, exactement comme le fait `vi.mock(..., importOriginal)`
      // du test unitaire : le module de remplacement réexporte le produit et ne
      // change qu'un booléen. Les paliers, les montants et `ORG_FREE_SEATS`
      // restent ceux du produit — une grille recopiée serait une seconde grille
      // de tarifs, ce que `org-tiers.parity.test.ts` existe pour empêcher.
      //
      // ❌ Ne jamais étendre cette substitution à un autre mode : `npm run build`
      //    et `npm run dev` doivent voir le drapeau du produit, sans exception.
      ...(mode === 'e2e-stub'
        ? [
            {
              find: /^@\/modules\/billing\/premium-config$/,
              replacement: path.resolve(import.meta.dirname, './e2e/stubs/premium-config.e2e-stub.ts'),
            },
          ]
        : []),
      // Forme chaine, exactement comme l'ancien objet `{'@': …}` : Vite fait le
      // meme remplacement de prefixe. Une expression reguliere ici obligerait a
      // recoller le separateur a la main, et sous Windows a melanger `\` et `/`
      // dans le chemin rendu au scanner d'esbuild.
      { find: '@', replacement: path.resolve(import.meta.dirname, './src') },
    ],
  },
  // ─── Un cache de dependances PAR MODE ─────────────────────────────
  //
  // 🔴 Les deux serveurs de la suite E2E tournent EN MEME TEMPS (port 3000 en
  // mode par defaut, port 3210 en mode `e2e-stub`) et partageaient
  // `node_modules/.vite`. Depuis que leurs alias different — l'un substitue
  // `premium-config`, l'autre non — leurs dependances pre-empaquetees ne
  // s'accordent plus : chacun invalidait le cache de l'autre et se redemarrait,
  // en boucle. Mesure du 2026-09-08 : « The server is being restarted or
  // closed » a repetition, et une page blanche pour Playwright.
  //
  // ⚠️ Ne pas confondre avec un probleme de port : les serveurs demarraient
  // bien, c'est leur cache commun qui les faisait tourner en rond.
  cacheDir: mode === 'e2e-stub' ? 'node_modules/.vite-e2e-stub' : 'node_modules/.vite',
  build: {
    rolldownOptions: {
      output: {
        // En prod, drop tous les console.* — évite le leak de stack traces / IDs
        // (cf. faille §14). Pour debug en local, utiliser le serveur dev (vite).
        // Vite 8 minifie avec Oxc : c'est ici que vivent les anciens
        // `esbuild.drop` / `esbuild.pure`, qu'Oxc ne reprend pas.
        minify: {
          compress: { dropConsole: true, dropDebugger: true },
        },
        // Audit perf 2026-05-29 — chunking strategy revised. Goals:
        // 1. Isolate `recharts` (was bleeding 321 kB into auto-split
        //    chunks shared by Landing/Dashboard/Statistics). Now lazy and
        //    paid only by pages that actually render a chart.
        // 2. Pull `@supabase/supabase-js` and `@sentry/react` out of the
        //    main entry — both are bulky and were defaulting to `index`.
        // 3. Split `react-router` from `react`/`react-dom` to parallelize
        //    over HTTP/2.
        //
        // Vite 8 (Rolldown) : `manualChunks` est déprécié, la même fonction vit
        // dans `codeSplitting.groups`. 🔴 `includeDependenciesRecursively:
        // false` n'est pas un réglage de confort : par défaut, un groupe aspire
        // les dépendances de ses modules. `clsx`, partagé par `cn()` et par
        // recharts, partait ainsi dans `vendor-charts`, qui devenait un import
        // statique de l'entrée : chemin critique 304 → 511,5 ko au premier
        // build Vite 8. C'est le piège décrit plus bas pour `clsx`, que Rollup
        // ne faisait qu'à la demande et que Rolldown fait par défaut.
        codeSplitting: {
          groups: [
            // Catalogues croates : un chunk par namespace (`i18n-hr-org`), chargé
            // par les seuls visiteurs `hr`. Sous le nom du namespace, ils
            // s'ajoutaient à la somme fr + en que juge chaque plafond de catalogue.
            { name: hrCatalogChunk, priority: 100 },
            // Comparatifs « Cosmo vs X » à part du chunk `blog` : le registre
            // importe tous les articles fr en statique, et leur somme passait
            // le budget de page (74 ko > 70 ko, 2026-12-01).
            { name: 'blog-comparatifs', priority: 10, test: (id: string) => /[\\/]src[\\/]content[\\/]blog[\\/]cosmo-vs-[\w-]+\.mjs$/.test(id) },
            ...Object.entries(GROUP_PRIORITY).map(([name, priority]) => ({
              name,
              priority,
              test: (id: string) => chunkFor(id) === name,
            })),
          ],
        },
      },
    },
    chunkSizeWarningLimit: 400,
  }
}))

// Ordre de capture des groupes Rolldown : le plus prioritaire capture d'abord
// ses modules ET leurs dépendances. Les petits socles partagés passent avant
// les gros chunks lazy, pour qu'un module commun (`clsx`…) ne parte pas avec
// recharts ou FullCalendar.
const GROUP_PRIORITY: Record<string, number> = {
  'vendor-react': 100,
  'vendor-router': 90,
  'vendor-utils': 80,
  'vendor-scroll-lock': 70,
  'vendor-query': 60,
  'vendor-virtual': 55,
  'vendor-supabase': 50,
  'vendor-animation': 40,
  'vendor-daypicker': 30,
  'vendor-calendar': 20,
  'vendor-charts': 20,
  'vendor-gsap': 20,
  'vendor-ogl': 20,
};

function hrCatalogChunk(id: string): string | null {
  const m = /[\\/]src[\\/]locales[\\/]hr[\\/]([\w-]+)\.json$/.exec(id);
  return m ? `i18n-hr-${m[1]}` : null;
}

function chunkFor(id: string): string | null | undefined {
  if (id.includes('node_modules/react-router')) {
    return 'vendor-router';
  }
  // 🔴 Les trois chemins finissent par `/`, et ce n'est pas du style.
  // Sans lui, `node_modules/react` attrapait AUSSI `react-day-picker`,
  // `react-redux` (recharts), `react-remove-scroll`, `react-is`,
  // `react-style-singleton`, et Rollup y hissait leurs dépendances
  // (`date-fns` 4 de react-day-picker, `@date-fns/tz`, `use-sidecar`…).
  // Tout ça partait dans `vendor-react`, donc dans le CHEMIN CRITIQUE,
  // pour des modules que seuls des écrans lazy utilisent. Mesuré le
  // 2026-10-23 à la migration React 19 : chemin critique 328,8 → 302,6 ko
  // gzip, `vendor-react` 95,4 → 69,2 ko, sans toucher un plafond.
  if (id.includes('node_modules/react/') ||
      id.includes('node_modules/react-dom/') ||
      id.includes('node_modules/scheduler/')) {
    return 'vendor-react';
  }
  // ⚠️ PAS de chunk `vendor-radix`, et c'est délibéré.
  //
  // Regrouper les 20+ primitives Radix dans un chunk unique en faisait
  // un import STATIQUE de l'entrée dès qu'UNE seule était utilisée par
  // le shell (`TooltipProvider`, monté dans `App.tsx`). Vite préchargeait
  // alors les 45 ko du lot pour tout visiteur, y compris les 90 % de
  // primitives qui ne servent que dans une modale de page lazy.
  //
  // En laissant Rollup décider, chaque primitive part avec la page qui
  // l'utilise, et seules celles du shell restent dans l'entrée.
  //
  // Mesuré le 2026-08-26 : chemin critique 420,3 → 393,9 ko gzip
  // (−26,4 ko pour TOUT visiteur), contre +5,5 ko de duplication
  // répartie sur l'ensemble des chunks de page. On échange 5 ko payés
  // par quelques-uns contre 26 ko payés par tout le monde.
  //
  // 🔴 Ne pas « réoptimiser » en recréant un chunk Radix : ce serait
  // refaire exactement le bug. `npm run check:bundle` mesure désormais
  // le chemin critique COMPLET, pas la seule taille de l'entrée, donc
  // la régression serait attrapée.
  if (id.includes('node_modules/@radix-ui')) {
    return undefined;
  }
  // FullCalendar 7 et son `temporal-polyfill` (pair exigé, importé par lui seul) : lazy, `/agenda`.
  if (id.includes('node_modules/@fullcalendar') || id.includes('node_modules/temporal-polyfill')) {
    return 'vendor-calendar';
  }
  if (id.includes('node_modules/framer-motion')) {
    return 'vendor-animation';
  }
  // GSAP réservé à la landing (importé uniquement via src/lib/gsap.ts
  // depuis LandingPage, déjà React.lazy) → chunk chargé seulement
  // sur /welcome, zéro impact sur le bundle de l'app connectée.
  if (id.includes('node_modules/gsap') ||
      id.includes('node_modules/@gsap')) {
    return 'vendor-gsap';
  }
  // OGL : micro-runtime WebGL (~25 kB gzip) utilisé par UN seul
  // composant, le fond `LightRays` du hero entreprise, lui-même
  // React.lazy dans la landing. Chunk séparé pour qu'il ne parte
  // jamais avec `vendor-gsap` (chargé, lui, dès le track perso).
  if (id.includes('node_modules/ogl')) {
    return 'vendor-ogl';
  }
  if (id.includes('node_modules/recharts') ||
      id.includes('node_modules/d3-') ||
      id.includes('node_modules/victory-vendor')) {
    return 'vendor-charts';
  }
  if (id.includes('node_modules/@supabase')) {
    return 'vendor-supabase';
  }
  // @sentry N'EST PLUS force dans un chunk nomme : il est charge en
  // import() dynamique (monitoring.ts). Un manualChunk le hissait et
  // Vite le `modulepreload`ait depuis index.html — donc telecharge
  // par tout le monde au chargement, ce qui annulait la mise en
  // differe. Rollup lui donne desormais son propre chunk async.
  // ⚠️ `clsx` / `tailwind-merge` / `cva` DOIVENT être assignés
  // explicitement, et c'est le correctif le plus rentable du fichier.
  //
  // `cn()` (src/lib/utils.ts) est appelé par presque chaque composant,
  // donc `clsx` est dans le graphe de l'entrée. Mais recharts l'importe
  // AUSSI, et un module partagé entre l'entrée et un chunk manuel est
  // absorbé par le chunk manuel. `clsx` atterrissait donc dans
  // `vendor-charts` (117 ko gzip), ce qui en faisait un import STATIQUE
  // de l'entrée : Vite émettait `<link rel="modulepreload">` sur
  // `vendor-charts` dans `index.html`, et TOUT visiteur téléchargeait
  // recharts + d3, sur la landing, sur /login, partout, pour une
  // fonction utilitaire de 500 octets.
  //
  // Mesuré le 2026-08-25 : 117,6 ko gzip préchargés pour rien.
  // Le contrôle qui l'empêche de revenir est `npm run check:bundle`.
  // 2026-10-24 · SAUF la locale `en-US` (AM-6 de docs/PERFORMANCE.md) : seuls
  // les visiteurs anglais s'en servent, `loadDateLocale()` (src/i18n/format.ts)
  // la charge avant le montage. Gardée ici, elle partait chez TOUT visiteur
  // dans ce chunk du chemin critique, revenu à 4,8 % de son plafond.
  // Même règle pour toute locale chargée par `DATE_LOCALE_LOADERS` (`hr`) :
  // la liste ci-dessous doit rester celle de ce tableau.
  if (LAZY_DATE_FNS_LOCALE.test(id)) return undefined;
  // Sortis de `vendor-react` (cf. plus haut) : le calendrier et le
  // verrou de défilement des modales Radix ont chacun leur chunk lazy.
  // Laissés à Rollup, le second gonflait les barils `index-*` et faisait
  // passer leur cliquet (90,4 > 89,5 ko).
  if (id.includes('node_modules/react-day-picker') ||
      id.includes('node_modules/@date-fns/tz')) {
    return 'vendor-daypicker';
  }
  if (id.includes('node_modules/react-remove-scroll') ||
      id.includes('node_modules/react-style-singleton') ||
      id.includes('node_modules/use-callback-ref') ||
      id.includes('node_modules/use-sidecar') ||
      id.includes('node_modules/get-nonce') ||
      id.includes('node_modules/detect-node-es')) {
    return 'vendor-scroll-lock';
  }
  if (id.includes('node_modules/date-fns') ||
      id.includes('node_modules/lucide-react') ||
      id.includes('node_modules/clsx') ||
      id.includes('node_modules/tailwind-merge') ||
      id.includes('node_modules/class-variance-authority')) {
    return 'vendor-utils';
  }
  // ⚠️ La virtualisation AVANT la règle `@tanstack` : elle n'a rien à
  // faire dans `vendor-query`, qui est dans le CHEMIN CRITIQUE (préchargé
  // par index.html pour tout le monde). Seuls deux écrans lazy s'en
  // servent (tableau de /tasks, tableau Tâches de l'entreprise) ; la
  // laisser là coûtait ~5 ko gzip à chaque visiteur et a fait déborder
  // le cliquet de `vendor-query` (18,9 / 18,5, mesuré le 2026-10-03 :
  // `virtual-core` + `react-virtual` = 48 ko bruts sur 141).
  if (id.includes('node_modules/@tanstack/react-virtual') ||
      id.includes('node_modules/@tanstack/virtual-core')) {
    return 'vendor-virtual';
  }
  if (id.includes('node_modules/@tanstack')) {
    return 'vendor-query';
  }
  return null;
}
