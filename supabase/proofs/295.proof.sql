-- Preuve de la mig. 295 (file des webhooks).
--
-- Un bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), à
-- jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- O1 a dix livraisons anciennes, O2 une seule, plus récente.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0295';
  O1  constant uuid := '10000000-0000-0000-0000-000000000295';
  O2  constant uuid := '10000000-0000-0000-0000-000000001295';
  W1  constant uuid := '20000000-0000-0000-0000-000000000295';
  W2  constant uuid := '20000000-0000-0000-0000-000000001295';
  W3  constant uuid := '20000000-0000-0000-0000-000000002295';
  r   record;
  v_hooks uuid[];
  v_order text[];
  v_ok boolean;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 295 · File des webhooks : chaque organisation à son tour
-- ═══════════════════════════════════════════════════════════════════
--
-- Preuve : `supabase/proofs/295.proof.sql`.
--
-- `org_webhook_deliveries_due` (mig. 199) rend les livraisons par tour : la plus
-- ancienne de chaque organisation, puis la deuxième, etc. Dans une organisation,
-- l'ordre reste celui de création. Même signature, mêmes droits, mêmes lignes
-- dues : aucun changement de code. Ordre libre. Rejouable.
-- Appliquer : déplacer ce fichier dans `supabase/migration/` dans le commit qui
-- consigne l'entrée au ledger et la relecture au catalogue.
-- ═══════════════════════════════════════════════════════════════════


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
  $mig$;

  INSERT INTO auth.users (id, email) VALUES (A, 'admin-295@example.com');
  INSERT INTO public.organizations (id, name, owner_id, join_code) VALUES
    (O1, 'Preuve 295', A, 'PRV295AA'), (O2, 'Preuve 295 bis', A, 'PRV295BB');
  INSERT INTO public.org_webhooks (id, org_id, name, url, enabled) VALUES
    (W1, O1, 'Un', 'https://un.example.com/h', true),
    (W2, O2, 'Deux', 'https://deux.example.com/h', true),
    (W3, O2, 'Coupe', 'https://trois.example.com/h', false);
  -- Dates anciennes : devant toute livraison déjà en file.
  INSERT INTO public.org_webhook_deliveries (webhook_id, org_id, event, payload, created_at)
    SELECT W1, O1, 'task.created', jsonb_build_object('n', n), TIMESTAMPTZ '2000-01-01' + n * INTERVAL '1 minute'
      FROM generate_series(1, 10) AS n;
  INSERT INTO public.org_webhook_deliveries (webhook_id, org_id, event, payload, created_at, attempts) VALUES
    (W2, O2, 'task.created', '{"n": 99}', TIMESTAMPTZ '2000-01-02', 0),
    (W2, O2, 'task.created', '{"n": 98}', TIMESTAMPTZ '2000-01-01', 5),
    (W3, O2, 'task.created', '{"n": 97}', TIMESTAMPTZ '2000-01-01', 0);

  SELECT array_agg(d.webhook_id ORDER BY d.o) INTO v_hooks
    FROM public.org_webhook_deliveries_due(2) WITH ORDINALITY AS d(delivery_id, webhook_id, url, format, secret, event, payload, attempts, o);
  SELECT array_agg(d.payload ->> 'n' ORDER BY d.o) INTO v_order
    FROM public.org_webhook_deliveries_due(500) WITH ORDINALITY AS d(delivery_id, webhook_id, url, format, secret, event, payload, attempts, o)
   WHERE d.webhook_id IN (W1, W2, W3);

  FOR r IN
    SELECT * FROM (VALUES
      (1, 'les deux organisations passent au premier tour', v_hooks = ARRAY[W1, W2]),
      (2, 'ordre de creation garde dans une organisation ; epuisees et coupees exclues',
        v_order = ARRAY['1', '99', '2', '3', '4', '5', '6', '7', '8', '9', '10']),
      (3, 'droits : service_role seul',
        has_function_privilege('service_role', 'public.org_webhook_deliveries_due(integer)', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public.org_webhook_deliveries_due(integer)', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'public.org_webhook_deliveries_due(integer)', 'EXECUTE'))
    ) AS c(num, label, ok) ORDER BY num
  LOOP
    v_ok := COALESCE(r.ok, false);
    IF NOT v_ok THEN ko := ko + 1; END IF;
    res := res || format('%s %s %s', CASE WHEN v_ok THEN 'ok' ELSE 'ECHEC' END, lpad(r.num::text, 2, '0'), r.label);
  END LOOP;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END
$proof$;
