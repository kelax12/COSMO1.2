-- Preuve de la mig. 271 (`subscriptions_user_unique`), cas par cas.
--
-- Forme de `265.proof.sql` : un SEUL bloc `DO` terminé par `RAISE EXCEPTION`,
-- migration EMBARQUÉE (texte identique au fichier). Attendu :
--   « PREUVE-ANNULEE 0 ECHEC | ok … »
--
-- Les doublons reproduisent les formes mesurées en prod le 2026-12-20 :
--   A · plusieurs lignes `free` + 2 `premium` expirées, sans Stripe (compte à 23 lignes) ;
--   B · une ligne `free` + une ligne portant un abonnement Stripe ;
--   C · une ligne `free` + une ligne `premium` active non expirée ;
--   E · une seule ligne (témoin : intacte) ;
--   D · deux customers Stripe distincts : la migration doit REFUSER.
--
-- Vérifié :
--   01 D fait échouer la migration (aucun arbitrage deviné) ;
--   02-05 une ligne par compte, la bonne gardée, E intact ;
--   06-07 catalogue : contrainte UNIQUE posée, index simple retiré ;
--   08 un 2e INSERT pour un compte lève 23505 (la cause client ne peut plus doubler) ;
--   09 `INSERT … ON CONFLICT (user_id) DO UPDATE` (upsert Edge) passe et met à jour.
--
-- Procédure d'application en production (après accord d'Axel) :
--   1. relire le ledger : jamais d'entrée `271_` ;
--   2. Actions → `Schema prod` → `preuve: 271` (pas de préprod) : « PREUVE-ANNULEE 0 ECHEC » ;
--   3. appliquer le fichier sous le nom `271_subscriptions_user_unique` ;
--   4. relire au catalogue : contrainte `subscriptions_user_id_key`, plus de `idx_subscriptions_user_id`,
--      et `SELECT count(*) - count(DISTINCT user_id) FROM public.subscriptions` = 0.

DO $proof$
DECLARE
  r   text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-00000000a271';
  B   constant uuid := '00000000-0000-0000-0000-00000000b271';
  C   constant uuid := '00000000-0000-0000-0000-00000000c271';
  D   constant uuid := '00000000-0000-0000-0000-00000000d271';
  E   constant uuid := '00000000-0000-0000-0000-00000000e271';
  mig text;
  n   int;
  v   text;
BEGIN
  mig := $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 271 · Une seule ligne `subscriptions` par compte (finding S-7)
-- ═══════════════════════════════════════════════════════════════════
--
-- Pourquoi : `public.subscriptions` n'a qu'un index simple sur `user_id`.
-- Mesuré en prod le 2026-12-20 (lecture seule) : 109 lignes pour 82 comptes,
-- 5 comptes en double (23, 3, 2, 2, 2 lignes), le dernier créé le 2026-12-19.
-- Aucune de ces lignes ne porte `stripe_customer_id` ni
-- `stripe_subscription_id`, aucun `payment_records` sur ces comptes : rien de
-- facturable. Les 2 lignes `premium` du compte à 23 lignes sont des reliquats
-- d'avril 2026, expirés le 2026-05-06.
--
-- Cause : `BillingRepository.getSubscription()` et `fetchOwnSubscriptionRow()`
-- lisent puis insèrent une ligne `free` si rien n'existe. Deux appels
-- concurrents au montage (provider + page) insèrent chacun la leur : les
-- doublons mesurés sont espacés de 30 à 800 ms. Le client est corrigé dans le
-- même commit (un 23505 relit la ligne gagnante au lieu d'échouer).
--
-- Effet de bord réparé : `stripe-create-checkout` et `stripe-webhook` écrivent
-- par `upsert(..., { onConflict: 'user_id' })`. Sans contrainte UNIQUE,
-- Postgres refuse l'ordre (42P10, « no unique or exclusion constraint matching
-- the ON CONFLICT specification ») : tout checkout perso échouait. Latent tant
-- que `PREMIUM_ENFORCED = false`.
--
-- Ce que fait la migration :
--   1. verrouille la table (aucun insert concurrent entre le tri et la contrainte) ;
--   2. refuse de deviner : un compte avec deux `stripe_customer_id` ou deux
--      `stripe_subscription_id` distincts non NULL fait échouer la migration ;
--   3. garde par compte UNE ligne, dans cet ordre : celle qui porte un
--      abonnement Stripe, puis un customer Stripe, puis un premium actif non
--      expiré, puis la plus récemment mise à jour, puis la plus ancienne (`id`
--      en départage) ; supprime les autres (aucune FK ne pointe sur
--      `subscriptions.id`, ce n'est pas un journal de preuve) ;
--   4. remplace l'index simple par la contrainte UNIQUE `subscriptions_user_id_key`.
--
-- Ordre : migration AVANT le code client (le client sait traiter 23505, mais
-- l'upsert Edge en a besoin). Preuve : `supabase/proofs/271.proof.sql`.

LOCK TABLE public.subscriptions IN SHARE ROW EXCLUSIVE MODE;

DO $garde$
DECLARE
  ambigus int;
BEGIN
  SELECT count(*) INTO ambigus
    FROM (SELECT user_id
            FROM public.subscriptions
           GROUP BY user_id
          HAVING count(DISTINCT stripe_customer_id) > 1
              OR count(DISTINCT stripe_subscription_id) > 1) x;
  IF ambigus > 0 THEN
    RAISE EXCEPTION '271 : % compte(s) portent deux identifiants Stripe distincts, arbitrage manuel requis', ambigus;
  END IF;
END
$garde$;

WITH classees AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY user_id
           ORDER BY (stripe_subscription_id IS NOT NULL) DESC,
                    (stripe_customer_id IS NOT NULL) DESC,
                    (plan = 'premium' AND status = 'active'
                       AND coalesce(current_period_end > now(), false)) DESC,
                    updated_at DESC NULLS LAST,
                    created_at ASC,
                    id ASC
         ) AS rang
    FROM public.subscriptions
)
DELETE FROM public.subscriptions s
 USING classees c
 WHERE s.id = c.id
   AND c.rang > 1;

DROP INDEX IF EXISTS public.idx_subscriptions_user_id;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_user_id_key UNIQUE (user_id);
$mig$;

  INSERT INTO auth.users (id, email) VALUES
    (A, 'a271@proof.invalid'), (B, 'b271@proof.invalid'), (C, 'c271@proof.invalid'),
    (D, 'd271@proof.invalid'), (E, 'e271@proof.invalid');

  -- ── 01 · deux customers distincts : refus ──────────────────────────
  INSERT INTO public.subscriptions (user_id, plan, status, stripe_customer_id) VALUES
    (D, 'free', 'active', 'cus_proof271_d1'), (D, 'free', 'active', 'cus_proof271_d2');
  BEGIN
    EXECUTE mig;
    ko := ko + 1; r := r || 'ECHEC 01 D accepte'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '271 :%' THEN r := r || 'ok 01 D refuse'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 01 autre erreur %s', SQLERRM); END IF;
  END;
  DELETE FROM public.subscriptions WHERE user_id = D;

  -- ── Doublons à la forme de la prod ────────────────────────────────
  INSERT INTO public.subscriptions (user_id, plan, status, current_period_end, created_at, updated_at) VALUES
    (A, 'free',    'active', NULL,                  '2026-04-06 21:31', '2026-04-06 21:31'),
    (A, 'premium', 'active', '2026-05-06 21:44',    '2026-04-06 21:43', '2026-04-06 21:43'),
    (A, 'premium', 'active', '2026-05-06 21:44',    '2026-04-06 21:44', '2026-04-06 21:44'),
    (A, 'free',    'active', NULL,                  '2026-04-11 17:17', '2026-04-11 17:17'),
    (B, 'free',    'active', NULL,                  '2026-06-01', '2026-06-01'),
    (C, 'free',    'active', NULL,                  '2026-06-01', '2026-06-01'),
    (C, 'premium', 'active', now() + interval '20 days', '2026-05-01', '2026-05-01'),
    (E, 'free',    'active', NULL,                  '2026-07-01', '2026-07-01');
  INSERT INTO public.subscriptions (user_id, plan, status, current_period_end, stripe_customer_id, stripe_subscription_id, created_at, updated_at)
  VALUES (B, 'premium', 'active', now() + interval '10 days', 'cus_proof271_b', 'sub_proof271_b', '2026-05-01', '2026-05-01');

  EXECUTE mig;

  SELECT count(*) - count(DISTINCT user_id) INTO n FROM public.subscriptions;
  IF n = 0 THEN r := r || 'ok 02 une ligne par compte'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC 02 %s ligne(s) en trop', n); END IF;

  SELECT plan || '/' || coalesce(to_char(created_at, 'MM-DD HH24:MI'), '') INTO v FROM public.subscriptions WHERE user_id = A;
  IF v = 'free/04-11 17:17' THEN r := r || 'ok 03 A garde la plus recente'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC 03 A garde %s', v); END IF;

  SELECT stripe_subscription_id INTO v FROM public.subscriptions WHERE user_id = B;
  IF v = 'sub_proof271_b' THEN r := r || 'ok 04 B garde la ligne Stripe'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC 04 B garde %s', coalesce(v, 'NULL')); END IF;

  SELECT plan INTO v FROM public.subscriptions WHERE user_id = C;
  IF v = 'premium' THEN r := r || 'ok 05 C garde le premium actif'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC 05 C garde %s', v); END IF;

  SELECT count(*) INTO n FROM public.subscriptions WHERE user_id = E;
  IF n = 1 THEN r := r || 'ok 05b E intact'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC 05b E %s ligne(s)', n); END IF;

  -- ── Catalogue ─────────────────────────────────────────────────────
  SELECT count(*) INTO n FROM pg_constraint
   WHERE conrelid = 'public.subscriptions'::regclass AND conname = 'subscriptions_user_id_key' AND contype = 'u';
  IF n = 1 THEN r := r || 'ok 06 contrainte UNIQUE'::text;
  ELSE ko := ko + 1; r := r || 'ECHEC 06 contrainte absente'::text; END IF;

  SELECT count(*) INTO n FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_subscriptions_user_id';
  IF n = 0 THEN r := r || 'ok 07 index simple retire'::text;
  ELSE ko := ko + 1; r := r || 'ECHEC 07 index simple encore la'::text; END IF;

  -- ── La cause ne peut plus doubler ─────────────────────────────────
  BEGIN
    INSERT INTO public.subscriptions (user_id, plan, status) VALUES (E, 'free', 'active');
    ko := ko + 1; r := r || 'ECHEC 08 second insert accepte'::text;
  EXCEPTION WHEN unique_violation THEN
    r := r || 'ok 08 second insert refuse (23505)'::text;
  END;

  INSERT INTO public.subscriptions (user_id, plan, status, stripe_customer_id)
  VALUES (E, 'free', 'active', 'cus_proof271_e')
  ON CONFLICT (user_id) DO UPDATE SET stripe_customer_id = EXCLUDED.stripe_customer_id;
  SELECT count(*) INTO n FROM public.subscriptions WHERE user_id = E AND stripe_customer_id = 'cus_proof271_e';
  IF n = 1 THEN r := r || 'ok 09 upsert onConflict user_id'::text;
  ELSE ko := ko + 1; r := r || 'ECHEC 09 upsert'::text; END IF;

  RAISE EXCEPTION '%', format('PREUVE-ANNULEE %s ECHEC | %s', ko, array_to_string(r, ' | '));
END
$proof$;
