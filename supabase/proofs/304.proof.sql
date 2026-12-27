-- Preuve de la mig. 304 (la photo Google suit dans le profil).
--
-- Même forme que `303.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (sans son BEGIN/COMMIT), jamais jouée en production.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, les cas 01, 02 et 06 échouent.
-- A relié à Google après coup · B photo importée · C photo retirée · D rattrapage ·
-- E relié, photo retirée, reconnecté à Google avant la migration.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0304';
  B   constant uuid := '00000000-0000-0000-0000-0000000b0304';
  C   constant uuid := '00000000-0000-0000-0000-0000000c0304';
  D   constant uuid := '00000000-0000-0000-0000-0000000d0304';
  E   constant uuid := '00000000-0000-0000-0000-0000000e0304';
  v   text;
BEGIN
  -- D : relié à Google AVANT la migration, profil resté vide
  INSERT INTO auth.users (id, email, created_at, raw_user_meta_data)
  VALUES (D, 'd304@p304.invalid', now() - interval '2 days', '{}'::jsonb),
         (E, 'e304@p304.invalid', now() - interval '2 days', '{}'::jsonb);
  UPDATE auth.users SET raw_user_meta_data = '{"avatar_url":"https://lh3.googleusercontent.com/a/d1","picture":"https://lh3.googleusercontent.com/a/d1"}'::jsonb WHERE id = D;
  INSERT INTO auth.identities (user_id, provider, provider_id, identity_data, created_at, last_sign_in_at)
  VALUES (D, 'google', 'd304', '{"sub":"d304"}'::jsonb, now(), now()),
         (E, 'google', 'e304', '{"sub":"e304"}'::jsonb, now() - interval '1 day', now());
  UPDATE auth.users SET raw_user_meta_data = '{"avatar_url":"https://lh3.googleusercontent.com/a/e1","picture":"https://lh3.googleusercontent.com/a/e1"}'::jsonb WHERE id = E;
  UPDATE public.profiles SET avatar_url = NULL WHERE id IN (D, E);

  EXECUTE $mig$
CREATE OR REPLACE FUNCTION public.sync_google_photo(p_id uuid, p_old jsonb, p_new jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  c_google constant text := '^https://lh3\.googleusercontent\.com/';
  v_new    text := p_new ->> 'avatar_url';
BEGIN
  IF v_new IS NULL OR v_new !~ c_google OR length(v_new) > 2048
     OR v_new IS NOT DISTINCT FROM (p_old ->> 'avatar_url') THEN
    RETURN;
  END IF;

  UPDATE public.profiles
     SET avatar_url = v_new
   WHERE id = p_id
     AND avatar_url IS DISTINCT FROM v_new
     AND (avatar_url ~ c_google
          OR (avatar_url IS NULL
              AND p_old ->> 'avatar_url' IS NULL
              AND p_old ->> 'picture' IS NULL));
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_google_photo(uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_google_photo(uuid, jsonb, jsonb) TO service_role, supabase_auth_admin;

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  PERFORM public.create_profile_for_new_user(NEW.id, NEW.email, NEW.raw_user_meta_data);
  IF TG_OP = 'UPDATE' THEN
    PERFORM public.sync_google_photo(NEW.id, OLD.raw_user_meta_data, NEW.raw_user_meta_data);
  END IF;
  RETURN NEW;
END;
$function$;
UPDATE public.profiles p
   SET avatar_url = u.raw_user_meta_data ->> 'avatar_url'
  FROM auth.users u
 WHERE u.id = p.id
   AND u.raw_user_meta_data ->> 'avatar_url' ~ '^https://lh3\.googleusercontent\.com/'
   AND length(u.raw_user_meta_data ->> 'avatar_url') <= 2048
   AND p.avatar_url IS DISTINCT FROM u.raw_user_meta_data ->> 'avatar_url'
   AND (p.avatar_url ~ '^https://lh3\.googleusercontent\.com/'
        OR (p.avatar_url IS NULL
            AND EXISTS (SELECT 1 FROM auth.identities i
                         WHERE i.user_id = u.id AND i.provider = 'google'
                           AND i.created_at > u.created_at + interval '1 minute'
                           AND i.last_sign_in_at <= i.created_at + interval '1 minute')));
$mig$;

  INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    (A, 'a304@p304.invalid', '{}'::jsonb), (B, 'b304@p304.invalid', '{}'::jsonb), (C, 'c304@p304.invalid', '{}'::jsonb);

  -- 01 · Google relié après l'inscription : la photo arrive au profil
  UPDATE auth.users SET raw_user_meta_data = '{"avatar_url":"https://lh3.googleusercontent.com/a/a1","picture":"https://lh3.googleusercontent.com/a/a1"}'::jsonb WHERE id = A;
  SELECT avatar_url INTO v FROM public.profiles WHERE id = A;
  IF v = 'https://lh3.googleusercontent.com/a/a1' THEN res := res || 'ok 01 photo reliee'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 01 %s', v); END IF;

  -- 02 · photo changée chez Google : le profil suit
  UPDATE auth.users SET raw_user_meta_data = '{"avatar_url":"https://lh3.googleusercontent.com/a/a2","picture":"https://lh3.googleusercontent.com/a/a2"}'::jsonb WHERE id = A;
  SELECT avatar_url INTO v FROM public.profiles WHERE id = A;
  IF v = 'https://lh3.googleusercontent.com/a/a2' THEN res := res || 'ok 02 photo changee'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 02 %s', v); END IF;

  -- 03 · photo importée dans COSMO : Google ne la remplace pas
  UPDATE public.profiles SET avatar_url = 'data:image/png;base64,AAAA' WHERE id = B;
  UPDATE auth.users SET raw_user_meta_data = '{"avatar_url":"https://lh3.googleusercontent.com/a/b1","picture":"https://lh3.googleusercontent.com/a/b1"}'::jsonb WHERE id = B;
  SELECT avatar_url INTO v FROM public.profiles WHERE id = B;
  IF v = 'data:image/png;base64,AAAA' THEN res := res || 'ok 03 photo importee gardee'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 03 %s', v); END IF;

  -- 04 · photo retirée, puis nouvelle connexion Google : elle ne revient pas
  UPDATE auth.users SET raw_user_meta_data = '{"avatar_url":"https://lh3.googleusercontent.com/a/c1","picture":"https://lh3.googleusercontent.com/a/c1"}'::jsonb WHERE id = C;
  UPDATE auth.users SET raw_user_meta_data = '{"picture":"https://lh3.googleusercontent.com/a/c1"}'::jsonb WHERE id = C;
  UPDATE public.profiles SET avatar_url = NULL WHERE id = C;
  UPDATE auth.users SET raw_user_meta_data = '{"avatar_url":"https://lh3.googleusercontent.com/a/c1","picture":"https://lh3.googleusercontent.com/a/c1"}'::jsonb WHERE id = C;
  SELECT avatar_url INTO v FROM public.profiles WHERE id = C;
  IF v IS NULL THEN res := res || 'ok 04 photo retiree'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 04 %s', v); END IF;

  -- 05 · une adresse hors Google n'entre pas. Appel direct : par `auth.users`,
  -- la contrainte `profiles_avatar_url_valid` refuse avant d'arriver ici.
  PERFORM public.sync_google_photo(A, '{}'::jsonb, '{"avatar_url":"https://evil.invalid/x.png"}'::jsonb);
  SELECT avatar_url INTO v FROM public.profiles WHERE id = A;
  IF v = 'https://lh3.googleusercontent.com/a/a2' THEN res := res || 'ok 05 autre hote refuse'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 05 %s', v); END IF;

  -- 06 · rattrapage des comptes déjà reliés
  SELECT avatar_url INTO v FROM public.profiles WHERE id = D;
  IF v = 'https://lh3.googleusercontent.com/a/d1' THEN res := res || 'ok 06 rattrapage'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 06 %s', v); END IF;

  -- 07 · fonction fermée aux comptes de l'app, ouverte au service de connexion
  IF to_regprocedure('public.sync_google_photo(uuid,jsonb,jsonb)') IS NOT NULL
     AND NOT has_function_privilege('authenticated', 'public.sync_google_photo(uuid,jsonb,jsonb)', 'EXECUTE')
     AND has_function_privilege('supabase_auth_admin', 'public.sync_google_photo(uuid,jsonb,jsonb)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.sync_google_photo(uuid,jsonb,jsonb)', 'EXECUTE') THEN
    res := res || 'ok 07 droits'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 07'::text; END IF;

  -- 08 · photo retirée puis reconnexion Google, avant la migration : pas republiée
  SELECT avatar_url INTO v FROM public.profiles WHERE id = E;
  IF FOUND AND v IS NULL THEN res := res || 'ok 08 retrait respecte'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 08 %s', v); END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END;
$proof$;
