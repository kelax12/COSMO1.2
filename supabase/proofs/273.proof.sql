-- Preuve de la mig. 273 (santé déclarée d'un objectif), acteur par acteur.
--
-- Même forme que `275.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (sans BEGIN ni COMMIT), à jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, 01 échoue (colonne absente).
--
-- Acteurs de O : A admin · E membre avec `okr.create` · L membre sans ce droit ·
--   S avec le droit mais suspendu · X admin d'une AUTRE organisation · anon.
-- K1 objectif ouvert à tous ; K2 réservé à l'équipe EQ, où E n'est pas.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0273';
  E   constant uuid := '00000000-0000-0000-0000-0000000b0273';
  L   constant uuid := '00000000-0000-0000-0000-0000000c0273';
  S   constant uuid := '00000000-0000-0000-0000-0000000d0273';
  X   constant uuid := '00000000-0000-0000-0000-0000000e0273';
  O   constant uuid := '10000000-0000-0000-0000-000000000273';
  O2  constant uuid := '10000000-0000-0000-0000-000000001273';
  EQ  constant uuid := '20000000-0000-0000-0000-000000000273';
  K1  constant uuid := '30000000-0000-0000-0000-000000000273';
  K2  constant uuid := '30000000-0000-0000-0000-000000001273';
  vieux constant timestamptz := now() - interval '9 days';
  v_who uuid;
  n   int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 273 · Santé déclarée d'un objectif d'entreprise
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175319), relue au catalogue.
--
-- Preuve : `supabase/proofs/273.proof.sql`.
--
--   · Une santé et sa date, rien d'autre : ni note, ni confiance, ni rythme.
--   · Droit : aucune policy nouvelle. `team_okrs_update` (mig. 212) reste seule
--     juge (`okr.create` ET objectif visible) : déclarer = modifier.
--   · La date se déduit au serveur. Redéclarer la même santé la rafraîchit :
--     `UPDATE OF health` se déclenche dès que la colonne est écrite, même à
--     l'identique.
--
-- Ordre : indifférent par rapport au front, qui masque la santé tant que la
-- colonne manque. Idempotente. Une attente de verrou de plus de 5 s annule tout.


SET LOCAL lock_timeout = '5s';

ALTER TABLE public.team_okrs
  ADD COLUMN IF NOT EXISTS health            TEXT,
  ADD COLUMN IF NOT EXISTS health_updated_at TIMESTAMPTZ;

ALTER TABLE public.team_okrs
  DROP CONSTRAINT IF EXISTS team_okrs_health_check;
ALTER TABLE public.team_okrs
  ADD CONSTRAINT team_okrs_health_check
    CHECK (health IS NULL OR health IN ('on_track', 'at_risk', 'off_track'));

-- INVOKER : ne lit ni n'écrit aucune autre ligne.
CREATE OR REPLACE FUNCTION public.team_okr_health_stamp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  -- La date envoyée par un client n'est jamais retenue.
  NEW.health_updated_at := CASE WHEN NEW.health IS NULL THEN NULL ELSE now() END;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.team_okr_health_stamp() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_team_okr_health_stamp ON public.team_okrs;
CREATE TRIGGER trg_team_okr_health_stamp
  BEFORE INSERT OR UPDATE OF health, health_updated_at ON public.team_okrs
  FOR EACH ROW EXECUTE FUNCTION public.team_okr_health_stamp();
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p273.invalid' FROM unnest(ARRAY[A,E,L,S,X]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p273.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P273','P273J',A),(O2,'P273B','P273K',X);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES
    (O,A,'admin',NULL),(O,E,'member',A),(O,L,'member',A),(O,S,'member',A),(O2,X,'admin',NULL)
    ON CONFLICT DO NOTHING;
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  INSERT INTO public.org_member_permissions(org_id,user_id,can_create_okr) VALUES (O,E,true),(O,L,false),(O,S,true)
    ON CONFLICT (org_id,user_id) DO UPDATE SET can_create_okr = EXCLUDED.can_create_okr;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  UPDATE public.organization_members SET suspended_at = now() WHERE org_id = O AND user_id = S;
  INSERT INTO public.org_teams(id,org_id,name) VALUES (EQ,O,'EQ');
  INSERT INTO public.org_team_members(team_id,org_id,user_id) VALUES (EQ,O,L);
  INSERT INTO public.team_okrs(id,org_id,title,created_by,audience) VALUES (K1,O,'K1',A,'org'),(K2,O,'K2',A,'teams');
  INSERT INTO public.team_okr_teams(okr_id,org_id,team_id) VALUES (K2,O,EQ);

  -- 01 · un objectif existant n'a aucune santé inventée
  SELECT count(*) INTO n FROM public.team_okrs WHERE org_id = O AND health IS NULL AND health_updated_at IS NULL;
  IF n = 2 THEN res := res || 'ok 01 aucune sante inventee'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 01 ' || n); END IF;

  -- 02 · qui peut modifier déclare ; la date envoyée n'est pas retenue
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', E::text, true);
  UPDATE public.team_okrs SET health = 'at_risk', health_updated_at = '2001-01-01' WHERE id = K1;
  EXECUTE 'RESET ROLE';
  IF EXISTS (SELECT 1 FROM public.team_okrs WHERE id = K1 AND health = 'at_risk' AND health_updated_at = now())
  THEN res := res || 'ok 02 declaree et datee par le serveur'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 02'::text; END IF;

  -- 03 · redéclarer la même santé la redate ; 04 · une autre modification non
  ALTER TABLE public.team_okrs DISABLE TRIGGER trg_team_okr_health_stamp;
  UPDATE public.team_okrs SET health_updated_at = vieux WHERE id = K1;
  ALTER TABLE public.team_okrs ENABLE TRIGGER trg_team_okr_health_stamp;
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.team_okrs SET title = 'K1 bis' WHERE id = K1;
  IF EXISTS (SELECT 1 FROM public.team_okrs WHERE id = K1 AND title = 'K1 bis' AND health_updated_at = vieux)
  THEN res := res || 'ok 04 un autre champ ne redate pas'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 04'::text; END IF;
  UPDATE public.team_okrs SET health = 'at_risk' WHERE id = K1;
  IF EXISTS (SELECT 1 FROM public.team_okrs WHERE id = K1 AND health_updated_at = now())
  THEN res := res || 'ok 03 redeclarer redate'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 03'::text; END IF;

  -- 05 · valeur hors vocabulaire refusée
  BEGIN
    UPDATE public.team_okrs SET health = 'parfait' WHERE id = K1;
    ko := ko+1; res := res || 'ECHEC 05 valeur inconnue acceptee'::text;
  EXCEPTION WHEN check_violation THEN res := res || 'ok 05 valeur inconnue refusee'::text;
  END;

  -- 06 · sans droit, suspendu, autre organisation : 0 ligne
  FOREACH v_who IN ARRAY ARRAY[L,S,X] LOOP
    PERFORM set_config('request.jwt.claim.sub', v_who::text, true);
    UPDATE public.team_okrs SET health = 'on_track' WHERE id = K1;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n = 0 THEN res := res || ('ok 06 refuse a ' || right(v_who::text, 5));
    ELSE ko := ko+1; res := res || ('ECHEC 06 accepte a ' || right(v_who::text, 5)); END IF;
  END LOOP;

  -- 07 · le droit ne suffit pas sur un objectif qu'on ne voit pas
  PERFORM set_config('request.jwt.claim.sub', E::text, true);
  UPDATE public.team_okrs SET health = 'on_track' WHERE id = K2;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN res := res || 'ok 07 objectif invisible : refuse'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 07'::text; END IF;

  -- 08 · retirer la santé retire sa date
  UPDATE public.team_okrs SET health = NULL WHERE id = K1;
  IF EXISTS (SELECT 1 FROM public.team_okrs WHERE id = K1 AND health IS NULL AND health_updated_at IS NULL)
  THEN res := res || 'ok 08 retrait sans date'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 08'::text; END IF;

  -- 09 · anon
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  EXECUTE 'SET LOCAL ROLE anon';
  BEGIN
    UPDATE public.team_okrs SET health = 'on_track' WHERE id = K1;
    GET DIAGNOSTICS n = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN n := 0;
  END;
  EXECUTE 'RESET ROLE';
  IF n = 0 THEN res := res || 'ok 09 anon refuse'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 09'::text; END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
