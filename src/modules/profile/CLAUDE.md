# Module `profile` · profil social (mig. 270)

**Quand lire** : en touchant `src/modules/profile/**`, la visibilité d'un élément, le pseudo. Décisions : [`docs/propositions/2026-11-29-menu-compte-et-profil.md`](../../../docs/propositions/2026-11-29-menu-compte-et-profil.md). **Fait foi** : le code et `get_profile`.

- 🔴 Un profil se lit par la RPC `get_profile` SEULE : elle décide qui voit quoi (propriétaire, ami, visiteur). ❌ Filtrer côté client, ❌ lire une table pour un profil d'autrui.
- ✅ Trois niveaux `private | friends | public` (`@/lib/visibility`). Habitude : réglage propre. OKR, tâche, catégorie : `null` = comme la catégorie (héritée des parentes), le réglage propre l'emporte.
- ❌ `null` pour une habitude (`invalid_input`). ❌ Changer la visibilité d'une tâche partagée depuis le compte d'un collaborateur (trigger `visibility_owner_only`).
- ✅ Grille du temps travaillé : 26 semaines, paliers fixes (`workTimeLevel`), chaque occurrence d'un récurrent comptée. ⚠️ Définition tenue à trois endroits : `get_work_time_stats` (Statistiques), `_work_time_days` (SQL), `work-time.ts` (démo).
- ⚠️ `username.ts` copie la SQL (mots réservés, dérivation du nom) : une retouche se reporte des deux côtés.
- ⚠️ `get_my_habits` ne rend pas `visibility` : la visibilité d'une habitude se lit dans le profil du propriétaire.
- Démo : profil du compte démo construit depuis les dépôts démo injectés (`DemoProfileSources`), réglages sous `cosmo_profile`, amis fictifs dans `local.seed.ts` (ids de `DEMO_FRIENDS`). Signalement : `demo_unavailable`.
- ⚠️ La mig. `270` est en production, mais la page reste masquée : `PROFILE_ENABLED = false` (`src/lib/profile-flag.ts`) retire ses points d'entrée, les routes restent montées. ❌ L'activer sans l'accord d'Axel.
