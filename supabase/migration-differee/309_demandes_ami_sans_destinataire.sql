-- ═══════════════════════════════════════════════════════════════════
-- 309 · Demandes d'ami sans destinataire : effacées après 90 jours
-- ═══════════════════════════════════════════════════════════════════
--
-- Écrite, pas encore en production (`supabase/migration-differee/`).
-- Preuve : `supabase/proofs/309.proof.sql`. Décision d'Axel du 2026-12-27.
--
-- Une demande envoyée à une adresse sans compte garde cette adresse sans
-- `receiver_id`. Une demande qui a un destinataire n'est jamais touchée.
-- Idempotente.

BEGIN;

SET LOCAL lock_timeout = '5s';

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

COMMIT;
