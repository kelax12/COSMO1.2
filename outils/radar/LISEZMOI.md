# Radar de prospection · étape A, collecte

> **Quand lire** : en touchant `outils/radar/collecte.mjs` ou `phrases.json`. **Fait foi** : ces deux fichiers. Tri et score (B, C) : `FORMAT.md`.

- Lancement : `node outils/radar/collecte.mjs` (essai sans écriture : `--sec`), puis `node outils/radar/radar.mjs --entree <prive>/radar/signaux-AAAA-MM-JJ.json`. Tâche planifiée Windows `Cosmo Radar`, 7 h, enchaîne les deux.
- Sorties : `<checkout principal>/prive/radar/` (ou `RADAR_SORTIE`) : `signaux-AAAA-MM-JJ.json` (format de `FORMAT.md`), `AAAA-MM-JJ.md` (lecture), `vus.json` (clés déjà vues, oubliées après 60 j ; un second passage du jour complète le fichier). ❌ Jamais une sortie dans le dépôt (PUBLIC, ADR 0008).
- Hors `scripts/` : outil d'acquisition, hors budget des gardes (MAI-02).
- Sources : recherche Reddit en RSS (une requête toutes les 7 s, abandon après 3 refus), API Algolia de Hacker News (mots de la phrase, 7 jours), flux RSS Maddyness filtré sur les levées. ❌ Pas d'aspiration de X ni de LinkedIn.
- Reddit : API officielle (OAuth app-only, une requête par seconde) si `REDDIT_CLIENT_ID` et `REDDIT_CLIENT_SECRET` existent (app de type « script » créée par Axel sur reddit.com/prefs/apps ; `prive/radar/lancer-radar.cmd` les charge depuis `prive/radar/reddit.env`, deux lignes `CLE=valeur`. Lecture par l'environnement seulement : un fichier lu puis envoyé déclenche CodeQL `js/file-access-to-http`) ; sinon repli sur le RSS anonyme, que Reddit refuse souvent (404, 429). ❌ Jamais ces identifiants dans le dépôt.
- Un résultat Reddit ou HN n'est gardé que s'il contient la phrase exacte (`contientPhrase`) : Algolia cherche mot à mot et ramenait des fils hors sujet.
- ❌ Aucun envoi.
- Non branché : inscrits à mail pro et visiteurs non convertis. `traffic_hits` n'a aucune policy, la session du CLI ne lit que les données d'Axel (RLS) : il faut une RPC admin en lecture (`is_admin()`, `aal2`) décidée par Axel. ❌ Jamais de `service_role` ni d'écriture par le MCP Supabase.
