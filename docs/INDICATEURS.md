<!-- GENERE par scripts/indicateurs.mjs. NE PAS EDITER A LA MAIN. Regenerer : npm run indicateurs -->

# Indicateurs COSMO

> **Quand lire** : avant d'affirmer l'état de santé du dépôt ou de la prod. **Fait foi** : les API lues par `scripts/indicateurs.mjs`.

> Ce document ne porte aucune note. Il remplace les notes sur 100 par six indicateurs mesurés, chacun daté et sourcé (ADR 0012).
> 🔴 **Fichier généré, ne pas éditer à la main.** `npm run indicateurs` (`scripts/indicateurs.mjs`) le réécrit ;
> `.github/workflows/indicateurs.yml` le régénère chaque lundi et le pousse sur `main`.
> Une valeur introuvable s'écrit « non mesuré », avec sa raison : jamais un chiffre de repli.

Régénéré le **2026-12-07 22:35 UTC**, au commit `e16c24b`. Alertes en cours : **1**.

| # | Indicateur | Valeur | Mesuré le | Source |
|---|---|---|---|---|
| 1 | Taux de vert de main (CI noyau) | 96 % (48 verts sur 50 runs) | 2026-12-05 | API GitHub Actions, [ci-noyau.yml](https://github.com/kelax12/COSMO1.2/actions/workflows/ci-noyau.yml), branche main |
| 2 | Délai de restauration éprouvé (drill mensuel) | 8 s, dernier vert le 2026-11-22 (il y a 15 j) | 2026-11-22 | API GitHub Actions, [restore-drill.yml](https://github.com/kelax12/COSMO1.2/actions/workflows/restore-drill.yml), job drill-auto |
| 3 | Présence de specs pour les parcours critiques | 10 sur 10 parcours avec une spec présente (100 %, présence, pas verdict) | 2026-12-07 | scripts/indicateurs.config.json et dossier e2e/ du dépôt |
| 4 | Contrôle des secrets | contrôle des échéances de rotation : vert, 30 entrées au registre | 2026-12-07 | dernier run de `Secrets age` et .github/secrets-registry.json |
| 5 | Dérive de la production | 1 sonde(s) rouge(s) sur 3 : Migration coverage | 2026-12-07 | API GitHub Actions, [deploy-sha-drift.yml](https://github.com/kelax12/COSMO1.2/actions/workflows/deploy-sha-drift.yml), [edge-deploy-drift.yml](https://github.com/kelax12/COSMO1.2/actions/workflows/edge-deploy-drift.yml), [migration-coverage.yml](https://github.com/kelax12/COSMO1.2/actions/workflows/migration-coverage.yml) |
| 6 | Incidents ouverts | 1 (ci-red 1, incident 0) | 2026-12-07 | API GitHub, issues ouvertes [ci-red](https://github.com/kelax12/COSMO1.2/issues?q=is%3Aissue+is%3Aopen+label%3Aci-red) et [incident](https://github.com/kelax12/COSMO1.2/issues?q=is%3Aissue+is%3Aopen+label%3Aincident) |

## Alertes

- 🔴 dérive de production : `Migration coverage` rouge (run du 2026-12-07, https://github.com/kelax12/COSMO1.2/actions/runs/47872440149)

Elles ouvrent ou mettent à jour l'issue `ci-red` (via `ci-alert.yml`), la liste de `workflows:` y contenant `Indicateurs`.

## Détail

### 1. Taux de vert de main (CI noyau)

- **Valeur** : 96 % (48 verts sur 50 runs)
- **Mesuré le** : 2026-12-05
- **Source** : API GitHub Actions, [ci-noyau.yml](https://github.com/kelax12/COSMO1.2/actions/workflows/ci-noyau.yml), branche main
- Fenêtre : les 50 derniers runs conclus du `CI noyau` sur `main` (du 2026-11-26 au 2026-12-05), annulés et sautés exclus.
- Dernier run : vert, https://github.com/kelax12/COSMO1.2/actions/runs/47584644955.
- Seuil d'alerte : moins de 80 %.

### 2. Délai de restauration éprouvé (drill mensuel)

- **Valeur** : 8 s, dernier vert le 2026-11-22 (il y a 15 j)
- **Mesuré le** : 2026-11-22
- **Source** : API GitHub Actions, [restore-drill.yml](https://github.com/kelax12/COSMO1.2/actions/workflows/restore-drill.yml), job drill-auto
- Durée du job `drill-auto` entier (téléchargement, déchiffrement, restauration, comparaison des comptages) : 1 min 28 s.
- Durée de l'étape de restauration seule : 8 s.
- Run : https://github.com/kelax12/COSMO1.2/actions/runs/45021085843.
- 🔴 Ce que ce chiffre n'est pas : le drill restaure dans un Postgres jetable du runner, pas sur la plateforme Supabase. Il ne chronomètre pas un vrai sinistre (`docs/DEPLOYMENT.md` § 7).
- Seuil d'alerte : aucun drill vert depuis 35 jours.

### 3. Présence de specs pour les parcours critiques

- **Valeur** : 10 sur 10 parcours avec une spec présente (100 %, présence, pas verdict)
- **Mesuré le** : 2026-12-07
- **Source** : scripts/indicateurs.config.json et dossier e2e/ du dépôt
- Parcours déclarés dans `scripts/indicateurs.config.json`, chacun avec au moins une spec `e2e/` présente dans le dépôt.
- Aucun parcours déclaré sans spec.
- 🔴 Couverture de PRÉSENCE : une spec existe, rien ne dit qu'elle est verte. Les e2e sont joués par `CI etendue`, qui ne bloque pas.
- Dernier run de `CI etendue` sur `main` : rouge le 2026-12-05, https://github.com/kelax12/COSMO1.2/actions/runs/47584644934.

### 4. Contrôle des secrets

- **Valeur** : contrôle des échéances de rotation : vert, 30 entrées au registre
- **Mesuré le** : 2026-12-07
- **Source** : dernier run de `Secrets age` et .github/secrets-registry.json
- 30 entrées de secret au registre `.github/secrets-registry.json` (noms seulement, jamais de valeur).
- Dernier run de `Secrets age` sur `main` : vert le 2026-12-07, https://github.com/kelax12/COSMO1.2/actions/runs/47899121231.
- Seuil d'alerte : le contrôle relève un écart.

### 5. Dérive de la production

- **Valeur** : 1 sonde(s) rouge(s) sur 3 : Migration coverage
- **Mesuré le** : 2026-12-07
- **Source** : API GitHub Actions, [deploy-sha-drift.yml](https://github.com/kelax12/COSMO1.2/actions/workflows/deploy-sha-drift.yml), [edge-deploy-drift.yml](https://github.com/kelax12/COSMO1.2/actions/workflows/edge-deploy-drift.yml), [migration-coverage.yml](https://github.com/kelax12/COSMO1.2/actions/workflows/migration-coverage.yml)
- Deploy SHA drift (le commit servi en production contre le dernier commit vert) : vert le 2026-12-07, https://github.com/kelax12/COSMO1.2/actions/runs/47813619249.
- Edge deploy drift (le code des Edge Functions deployees contre le depot) : vert le 2026-12-07, https://github.com/kelax12/COSMO1.2/actions/runs/47879647211.
- Migration coverage (les fichiers de migration contre le ledger de production) : rouge le 2026-12-07, https://github.com/kelax12/COSMO1.2/actions/runs/47872440149.
- Dernier run conclu de chaque sonde sur `main`. Les trois tournent sans déclencheur humain.
- Seuil d'alerte : une sonde rouge.

### 6. Incidents ouverts

- **Valeur** : 1 (ci-red 1, incident 0)
- **Mesuré le** : 2026-12-07
- **Source** : API GitHub, issues ouvertes [ci-red](https://github.com/kelax12/COSMO1.2/issues?q=is%3Aissue+is%3Aopen+label%3Aci-red) et [incident](https://github.com/kelax12/COSMO1.2/issues?q=is%3Aissue+is%3Aopen+label%3Aincident)
- Issues `ci-red` ouvertes : #199 CI vert d64e430fe55cf776865c40427f767e929c2ad429 (success, noyau/claude-sec13-co (ouverte le 2026-11-21).
- Aucune issue `incident` ouverte.
- Une issue ouverte est un incident non refermé. Une issue `ci-red` se referme une fois la CI revenue au vert (c'est ce qui réarme l'alerte).

## Audit externe semestriel

- Dernier audit externe : **2026-11-06** (rapport de l'audit du 2026-11-06 pour le premier).
- Prochain au plus tard : **2027-05-06**, dans 150 jours.
- Après chaque audit, `auditExterne.dernier` de `scripts/indicateurs.config.json` est recalé sur la date de son rapport.

## Seuils d'alerte

| Indicateur | Alerte quand |
|---|---|
| Taux de vert de `main` | sous 80 % sur les 50 derniers runs conclus |
| Délai de restauration | aucun drill vert depuis 35 jours |
| Contrôle des secrets | le contrôle des échéances de rotation relève un écart |
| Dérive de la production | une des trois sondes rouge |
| Audit externe | échéance semestrielle dépassée |
| Tout indicateur | illisible : « non mesuré » compte comme une alerte (échec fermé) |

Les seuils sont des constantes de `scripts/indicateurs.mjs`. Un dépassement dit qu'une chose doit bouger, jamais que la borne est trop basse.

