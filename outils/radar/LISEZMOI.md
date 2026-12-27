# Radar de prospection · étape A, collecte

> **Quand lire** : en touchant `outils/radar/collecte.mjs` ou `phrases.json`. **Fait foi** : ces deux fichiers. Tri et score (B, C) : `FORMAT.md`.

- Lancement : `node outils/radar/collecte.mjs` (essai sans écriture : `--sec`), puis `node outils/radar/radar.mjs --entree <prive>/radar/signaux-AAAA-MM-JJ.json`. Tâche planifiée Windows `Cosmo Radar`, 7 h, enchaîne les deux.
- Sorties : `<checkout principal>/prive/radar/` (ou `RADAR_SORTIE`) : `signaux-AAAA-MM-JJ.json` (format de `FORMAT.md`), `AAAA-MM-JJ.md` (lecture), `vus.json` (clés déjà vues, oubliées après 60 j ; un second passage du jour complète le fichier). ❌ Jamais une sortie dans le dépôt (PUBLIC, ADR 0008).
- Hors `scripts/` : outil d'acquisition, hors budget des gardes (MAI-02).
- Sources : API Algolia de Hacker News (par nom d'outil, 7 jours), flux RSS Maddyness filtré sur les levées. ❌ Pas d'aspiration de X, de LinkedIn ni de Reddit.
- Reddit : inactif. L'usage commercial de l'API demande l'accord écrit de Reddit ; `redditApi` ne tourne que si `REDDIT_CLIENT_ID` et `REDDIT_CLIENT_SECRET` existent. ❌ Pas de repli RSS anonyme, pas d'outil qui passe les contrôles anti-robots.
- Hacker News : gardé si une même phrase nomme l'outil et exprime une plainte ou un départ (`passagePlainte`, champ `passage`). `phrases.json` ne sert qu'à Reddit.
- Rapport Discord du jour : `prive/radar/outil/discord.mjs`, enchaîné par `lancer-radar.cmd`.
- ❌ Aucun envoi.
- Non branché : inscrits à mail pro et visiteurs non convertis. `traffic_hits` n'a aucune policy, la session du CLI ne lit que les données d'Axel (RLS) : il faut une RPC admin en lecture (`is_admin()`, `aal2`) décidée par Axel. ❌ Jamais de `service_role` ni d'écriture par le MCP Supabase.
