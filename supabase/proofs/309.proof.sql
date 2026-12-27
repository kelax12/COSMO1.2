-- Preuve de la mig. 309 (demandes d'ami sans destinataire effacées après 90 jours).
--
-- Bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), jamais
-- joué en production.   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0309';
  B   constant uuid := '00000000-0000-0000-0000-0000000b0309';
  n   int;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (A, 'a309@p309.invalid'), (B, 'b309@p309.invalid');
  INSERT INTO public.friend_requests (sender_id, email, status) VALUES
    (A, 'vieille@p309.invalid', 'pending'),
    (A, 'recente@p309.invalid', 'pending'),
    (A, 'b309@p309.invalid', 'pending');
  UPDATE public.friend_requests SET sent_at = now() - interval '91 days', created_at = now() - interval '91 days'
   WHERE sender_id = A AND email IN ('vieille@p309.invalid', 'b309@p309.invalid');
  UPDATE public.friend_requests SET sent_at = now() - interval '89 days', created_at = now() - interval '89 days'
   WHERE sender_id = A AND email = 'recente@p309.invalid';
  EXECUTE $mig$
CREATE OR REPLACE FUNCTION public.purge_unclaimed_friend_requests()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_count integer;
BEGIN
  DELETE FROM public.friend_requests
   WHERE receiver_id IS NULL
     AND COALESCE(sent_at, created_at) < now() - interval '90 days';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.purge_unclaimed_friend_requests() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('cosmo-purge-friend-requests')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cosmo-purge-friend-requests');
SELECT cron.schedule('cosmo-purge-friend-requests', '45 3 * * *', $cron$SELECT public.purge_unclaimed_friend_requests();$cron$);
$mig$;

  -- Témoin : les trois lignes sont là, vieillies, et seule celle de B a un destinataire.
  SELECT count(*) INTO n FROM public.friend_requests WHERE sender_id = A
     AND sent_at < now() - interval '88 days' AND (receiver_id IS NOT NULL) = (email = 'b309@p309.invalid');
  IF n = 3 THEN res := res || 'ok 01 trois demandes vieillies'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 01 ' || COALESCE((n)::text, 'null')); END IF;

  PERFORM public.purge_unclaimed_friend_requests();
  SELECT count(*) INTO n FROM public.friend_requests WHERE sender_id = A AND email = 'vieille@p309.invalid';
  IF n = 0 THEN res := res || 'ok 02 91 jours sans destinataire : effacee'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 02 ' || COALESCE((n)::text, 'null')); END IF;
  SELECT count(*) INTO n FROM public.friend_requests WHERE sender_id = A AND email = 'recente@p309.invalid';
  IF n = 1 THEN res := res || 'ok 03 89 jours : gardee'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 03 ' || COALESCE((n)::text, 'null')); END IF;
  SELECT count(*) INTO n FROM public.friend_requests WHERE sender_id = A AND receiver_id = B;
  IF n = 1 THEN res := res || 'ok 04 demande avec destinataire : gardee'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 04 ' || COALESCE((n)::text, 'null')); END IF;
  IF NOT has_function_privilege('anon', 'public.purge_unclaimed_friend_requests()', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'public.purge_unclaimed_friend_requests()', 'EXECUTE') THEN res := res || 'ok 05 aucun client ne lance la purge'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 05 ' || COALESCE(('droit ouvert')::text, 'null')); END IF;
  SELECT count(*) INTO n FROM cron.job WHERE jobname = 'cosmo-purge-friend-requests';
  IF n = 1 THEN res := res || 'ok 06 tache quotidienne posee'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 06 ' || COALESCE((n)::text, 'null')); END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END;
$proof$;
