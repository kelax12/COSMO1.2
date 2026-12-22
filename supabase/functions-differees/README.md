# Fonctions écrites, pas encore en service

> **Quand lire** : au moment d'activer le point du lundi et les rapports programmés.
> **Fait foi** : le code. Ce dossier n'est ni déployé, ni compté, ni appelé ; ses imports `../_shared/` valent après le déplacement. Les règles pures qu'il utilise sont déjà dans `supabase/functions/_shared/` (`org-schedule`, `org-monday`, `org-report-mail`), testées par `src/org-scheduled-mail.test.ts`.

## Mettre en service, dans cet ordre

1. Jouer `supabase/proofs/280.proof.sql` (attendu : « PREUVE-ANNULEE 0 ECHEC »), appliquer `migration-differee/280_org_mail_subscriptions.sql`, la déplacer dans `migration/`, régénérer le contrat. Dans le même commit, écrire les deux décisions que les gardes exigent :
   - `scripts/check-erasure-coverage.mjs`, `DECISIONS` : `org_mail_subscriptions: { decision: 'cascade', via: 'organization_members' }` (la ligne part par sa clé composite, avec le compte) ;
   - `scripts/check-portability-export.mjs`, `TABLES_NON_EXPORTEES` : `org_mail_subscriptions` (réglage d'abonnement aux e-mails d'une organisation, comme `org_notification_settings`). À rouvrir si l'export doit restituer les réglages.
2. Déplacer `org-scheduled-mail/` et `org-mail-unsubscribe/` dans `supabase/functions/`, et `vercel-unsubscribe.ts` en `api/unsubscribe.ts`.
3. `supabase/config.toml` : `[functions.org-scheduled-mail]` et `[functions.org-mail-unsubscribe]`, `verify_jwt = false`.
4. `scripts/check-edge-smoke.mjs` : une sonde par fonction (refus 401 ou 503 pour l'envoi, 400 sans jeton pour la désinscription), et le compte de `scripts/gardes-posture.guard.test.mjs`.
5. `src/edge-mail-functions.guard.test.ts` et `src/edge-cron-lease.guard.test.ts` : ajouter `org-scheduled-mail`. `docs/FAITS.md` : 19 Edge Functions, 5 fonctions Vercel.
6. Déployer, puis poser dans l'application le réglage d'abonnement (une ligne `org_mail_subscriptions` par personne et par envoi).
7. Appliquer `281_org_scheduled_mail_cron.sql` : c'est ce qui déclenche les envois.

Arrêt d'urgence : `SELECT cron.unschedule('cosmo-org-scheduled-mail');`
