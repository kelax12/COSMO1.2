-- Preuve de la mig. 294 (signalement de profil).
--
-- Un bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), à
-- jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- Acteurs : S signale · C cible · anon. Le corps envoyé se lit sur la définition
-- vivante : la file de `pg_net` n'est pas la même d'un environnement à l'autre.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  S   constant uuid := '00000000-0000-0000-0000-0000000a0294';
  C   constant uuid := '00000000-0000-0000-0000-0000000b0294';
  r   record;
  v_def text;
  v_reports int;
  v_self text := 'accepte';
  v_anon text := 'accepte';
  v_ok boolean;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 294 · Alerte de signalement de profil : un message sans mention
-- ═══════════════════════════════════════════════════════════════════
--
-- Preuve : `supabase/proofs/294.proof.sql`.
--
-- `report_profile` (mig. 270) prévient l'équipe sur Discord. Le corps envoyé
-- porte désormais `allowed_mentions` vide. Rien d'autre ne change : mêmes
-- contrôles, même plafond, mêmes droits. Ordre libre. Rejouable.
-- Appliquer : déplacer ce fichier dans `supabase/migration/` dans le commit qui
-- consigne l'entrée au ledger et la relecture au catalogue.
-- ═══════════════════════════════════════════════════════════════════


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
  $mig$;

  INSERT INTO auth.users (id, email) VALUES (S, 'signale-294@example.com'), (C, 'cible-294@example.com');
  UPDATE public.profiles SET username = 'signale_294' WHERE id = S;
  UPDATE public.profiles SET username = 'cible_294' WHERE id = C;

  PERFORM set_config('request.jwt.claim.sub', S::text, true),
          set_config('request.jwt.claims', json_build_object('sub', S, 'role', 'authenticated')::text, true);
  PERFORM public.report_profile('cible_294', 'spam');
  PERFORM public.report_profile('cible_294', 'spam'); -- doublon ouvert : une seule ligne
  SELECT count(*) INTO v_reports FROM public.profile_reports WHERE reporter_id = S AND target_id = C;
  BEGIN
    PERFORM public.report_profile('signale_294', 'spam');
  EXCEPTION WHEN raise_exception THEN v_self := SQLERRM;
  END;
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
  BEGIN
    PERFORM public.report_profile('cible_294', 'spam');
  EXCEPTION WHEN raise_exception THEN v_anon := SQLERRM;
  END;
  v_def := pg_get_functiondef('public.report_profile(text,text)'::regprocedure);

  FOR r IN
    SELECT * FROM (VALUES
      (1, 'le message porte allowed_mentions vide',
        v_def ~ $re$'allowed_mentions',\s*jsonb_build_object\('parse',\s*'\[\]'::jsonb\)$re$),
      (2, 'un signalement repete ne cree qu une ligne', v_reports = 1),
      (3, 'se signaler soi-meme reste refuse', v_self = 'friend_user_not_found'),
      (4, 'hors session reste refuse', v_anon = 'not_authenticated'),
      (5, 'droits inchanges',
        has_function_privilege('authenticated', 'public.report_profile(text,text)', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'public.report_profile(text,text)', 'EXECUTE'))
    ) AS c(num, label, ok) ORDER BY num
  LOOP
    v_ok := COALESCE(r.ok, false);
    IF NOT v_ok THEN ko := ko + 1; END IF;
    res := res || format('%s %s %s', CASE WHEN v_ok THEN 'ok' ELSE 'ECHEC' END, lpad(r.num::text, 2, '0'), r.label);
  END LOOP;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END
$proof$;
