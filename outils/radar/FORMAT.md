# Radar · format d'entrée et de sortie (étapes B et C)

> **Quand lire** : en branchant la collecte (A) ou la table et la page de validation (D) sur le tri. **Fait foi** : `outils/radar/*.mjs` et `radar.test.mjs`.

Chaîne : collecte (A) → `signaux.json` → `node outils/radar/radar.mjs --entree signaux.json [--max 20] [--min 10] [--web]` → `prive/radar/top-AAAA-MM-JJ.json` → table et brouillons (D).

❌ Aucune donnée de prospect dans le dépôt (public, ADR 0008) : seul `exemple-signaux.json`, fictif. La sortie va dans `prive/radar/` (ou `--sortie`, `RADAR_SORTIE`).

## Entrée : un tableau, ou `{ "signaux": [...] }`

| Champ | Requis | Sens |
|---|---|---|
| `id` | oui | identifiant stable, unique par source |
| `texte` | oui | le message public, brut |
| `titre` | non | titre du fil |
| `source` | non | `reddit`, `hn`, `g2`, `capterra`, `cosmo-inscrit`… |
| `url` | non | lien public vers le message (sert de canal public) |
| `date` | non | ISO 8601 |
| `auteur` | non | `{ nom, pseudo, email, site, bio, entreprise }`, champs publics seulement ; `email` pour les inscrits Cosmo |

Une entrée sans `id` ou sans `texte` est écartée.

## Sortie

`{ version: 1, date, genere_le, total_signaux, retenus, sous_le_minimum, prospects: [...] }`. Chaque prospect = le signal d'entrée, plus :

- `rang` : 1 = meilleur.
- `tri` : `outil_quitte`, `outils_cites`, `plaintes` (`prix`, `complexite`, `lenteur`, `mobile`, `hors_ligne`, `fiabilite`, `support`), `cherche_alternative`, `taille_equipe` `{ nombre, tranche: solo | 2-10 | 11-50 | 51+ | equipe | inconnue }`, `langue` (`fr`, `en`, `inconnue`), `urgence` (`haute`, `moyenne`, `basse`).
- `enrichissement` : `site`, `domaine`, `mail_pro`, `inscrit_cosmo`, `entreprise`, `secteur`, `taille`, `contact`, `canal_public { type, valeur }`, `meta_site` (titre et description de la page d'accueil, avec `--web` seulement).
- `score` : `{ valeur: 1..5, raisons: [...] }`.

Top : scores 1 écartés, doublons (même id, ou même auteur et même outil) fusionnés, tri par score puis mail pro, équipe, date ; `--max` borne (20), `sous_le_minimum` signale moins de `--min` (10) retenus.

## Score (proposition, à fixer par Axel)

| Score | Sens | Exemple |
|---|---|---|
| 1 | mention neutre | « J'adore Notion. » |
| 2 | plainte légère, pas de départ | « L'app mobile de Trello plante. » |
| 3 | plainte nette, ou demande d'avis | « Monday est lent et le support ne répond pas. » |
| 4 | cherche une alternative et se plaint | « Asana trop cher, je veux migrer. » |
| 5 | niveau 4 + urgence, équipe ou mail pro | « Notion trop cher pour nos 12, alternative avant le renouvellement. » |

Un signal sans outil nommé perd un point (sauf inscrit Cosmo). Règles : `score.mjs`.

## Enrichissement : public seulement

- Site déduit d'un mail pro ou du champ `site` ; mail perso (gmail, outlook…) = pas de site.
- `--web` lit la seule page d'accueil du site (titre, description). ❌ LinkedIn, X et Twitter refusés, même en champ `site`.
- Aucun LLM ni clé : tri par lexique fr / en.
