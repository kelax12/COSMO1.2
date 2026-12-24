-- ═══════════════════════════════════════════════════════════════════
-- 295 · File des webhooks : chaque organisation à son tour
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-24 (ledger 20261224020347), relue au catalogue.
-- Preuve : `supabase/proofs/295.proof.sql`.
--
-- `org_webhook_deliveries_due` (mig. 199) rend les livraisons par tour : la plus
-- ancienne de chaque organisation, puis la deuxième, etc. Dans une organisation,
-- l'ordre reste celui de création. Même signature, mêmes droits, mêmes lignes
-- dues : aucun changement de code. Ordre libre. Rejouable.
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

CREATE OR REPLACE FUNCTION public.org_webhook_deliveries_due(p_limit integer DEFAULT 100)
RETURNS TABLE(delivery_id uuid, webhook_id uuid, url text, format text, secret text, event text, payload jsonb, attempts smallint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT q.id, q.webhook_id, q.url, q.format, q.secret, q.event, q.payload, q.attempts
    FROM (
      SELECT d.id, w.id AS webhook_id, w.url, w.format, w.secret, d.event, d.payload, d.attempts, d.created_at,
             row_number() OVER (PARTITION BY w.org_id ORDER BY d.created_at, d.id) AS tour
        FROM public.org_webhook_deliveries d
        JOIN public.org_webhooks w ON w.id = d.webhook_id
       WHERE d.delivered_at IS NULL AND d.attempts < 5 AND w.enabled
    ) q
   ORDER BY q.tour, q.created_at, q.id
   LIMIT LEAST(GREATEST(p_limit, 1), 500);
$function$;

REVOKE ALL ON FUNCTION public.org_webhook_deliveries_due(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.org_webhook_deliveries_due(integer) TO service_role;

COMMIT;
