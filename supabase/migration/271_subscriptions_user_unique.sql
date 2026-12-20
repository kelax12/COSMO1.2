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
