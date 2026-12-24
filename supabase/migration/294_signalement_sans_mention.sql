-- ═══════════════════════════════════════════════════════════════════
-- 294 · Alerte de signalement de profil : un message sans mention
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-24 (ledger 20261224020346), relue au catalogue.
-- Preuve : `supabase/proofs/294.proof.sql`.
--
-- `report_profile` (mig. 270) prévient l'équipe sur Discord. Le corps envoyé
-- porte désormais `allowed_mentions` vide. Rien d'autre ne change : mêmes
-- contrôles, même plafond, mêmes droits. Ordre libre. Rejouable.
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

CREATE OR REPLACE FUNCTION public.report_profile(p_username text, p_reason text) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid    uuid := auth.uid();
  v_target uuid;
  v_name   text;
  v_hook   text;
  v_row    uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;
  IF p_reason IS NULL OR p_reason NOT IN ('offensive', 'impersonation', 'spam', 'other') THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE = 'P0001';
  END IF;
  SELECT p.id, p.username INTO v_target, v_name FROM public.profiles p
   WHERE p.username = lower(btrim(p_username));
  IF v_target IS NULL OR v_target = v_uid THEN
    RAISE EXCEPTION 'friend_user_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.consume_rate_limit('profile_report:' || v_uid::text, 5, interval '1 day') THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.profile_reports (reporter_id, target_id, reason)
  VALUES (v_uid, v_target, p_reason)
  ON CONFLICT (reporter_id, target_id) WHERE handled_at IS NULL DO NOTHING
  RETURNING id INTO v_row;

  -- Alerte seulement pour un signalement nouveau. Sans secret Vault, le
  -- signalement reste enregistré : la console admin fait foi, Discord prévient.
  IF v_row IS NOT NULL THEN
    SELECT d.decrypted_secret INTO v_hook
      FROM vault.decrypted_secrets d WHERE d.name = 'cosmo_ops_webhook';
    IF coalesce(v_hook, '') <> '' THEN
      PERFORM net.http_post(
        url := v_hook,
        body := jsonb_build_object('content',
                  format(E'🚩 [cosmo/profil] Signalement de @%s (motif : %s). Console admin, section Signalements.',
                         v_name, p_reason),
                -- Le pseudo est un texte libre : le message ne notifie personne.
                'allowed_mentions', jsonb_build_object('parse', '[]'::jsonb)),
        headers := jsonb_build_object('Content-Type', 'application/json', 'User-Agent', 'cosmo-profil'),
        timeout_milliseconds := 10000
      );
    END IF;
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.report_profile(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_profile(text, text) TO authenticated, service_role;

COMMIT;
