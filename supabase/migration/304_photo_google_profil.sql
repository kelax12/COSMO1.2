-- ═══════════════════════════════════════════════════════════════════
-- 304 · La photo Google suit dans le profil
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-27 (ledger 20261227014158), relue au catalogue. Preuve : `supabase/proofs/304.proof.sql`.
--
-- `create_profile_for_new_user` ne fait rien quand le profil existe : une photo
-- Google arrivée après l'inscription (compte créé par e-mail puis relié), ou
-- changée chez Google, restait invisible pour les amis et collègues.
--
-- Règles :
--   - photo importée dans COSMO : jamais remplacée ;
--   - photo Google au profil : suit la nouvelle photo Google ;
--   - pas de photo : remplie seulement si le compte n'en avait aucune avant.
--     Retirer sa photo laisse `picture` dans la metadata : elle ne revient pas.
--
-- Le rattrapage ne touche que les comptes dont la photo Google est périmée, ou
-- absente alors que Google a été relié après l'inscription. Une photo retirée puis
-- remise dans la metadata par une reconnexion Google ne s'en distingue pas : le
-- compte reconnecté depuis la liaison est donc laissé tel quel.
-- ORDRE : indépendante du front. Idempotente.

BEGIN;

SET LOCAL lock_timeout = '5s';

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

-- ─── Rattrapage ────────────────────────────────────────────────────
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

COMMIT;
