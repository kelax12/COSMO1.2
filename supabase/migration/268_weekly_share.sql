-- ═══════════════════════════════════════════════════════════════════
-- Migration 268 : partage hebdo « Fait avec Cosmo » (P1 du plan backlinks)
--
-- Un utilisateur publie, s'il le veut, le rapport de sa semaine (tâches,
-- habitudes, OKR) sur une page publique `/hebdo/<jeton>`.
--
-- Cadrage tenu ici :
--   1. Opt-in : aucune ligne tant que l'auteur n'a rien publié ; `enabled`
--      vaut false par défaut. `indexable` vaut false par défaut (noindex).
--   2. La table n'a RIEN pour `anon` : la seule lecture publique est la RPC
--      `get_public_weekly_share(p_token)`, qui renvoie une liste blanche de
--      champs et seulement si le partage est actif. Pas de vue exposée : une
--      vue lisible par `anon` permettrait d'énumérer les jetons actifs.
--   3. Le jeton est un uuid tiré par la base (le client ne peut ni l'écrire
--      ni le modifier : GRANT par colonne). Révoquer = `revoke_weekly_share()`,
--      qui désactive ET tire un nouveau jeton : l'ancien lien meurt.
--   4. Aucun oracle : jeton inconnu et partage révoqué rendent le même NULL.
--   5. Le contenu publié est un instantané agrégé écrit par l'auteur lui-même
--      (ses propres données, ses choix d'affichage) ; taille bornée.
--   6. L'image (PNG du tableau d'habitudes, image OG) vit dans le bucket
--      public `weekly-share`, objet `<jeton>.png`. Bucket sans policy SELECT :
--      téléchargement par URL exacte, aucun listage (même principe que mig. 264).
--
-- Idempotente / rejouable.
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.weekly_shares (
  user_id      UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token        UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  enabled      BOOLEAN NOT NULL DEFAULT false,
  indexable    BOOLEAN NOT NULL DEFAULT false,
  display_name TEXT CHECK (display_name IS NULL OR char_length(display_name) <= 60),
  week_start   DATE,
  snapshot     JSONB NOT NULL DEFAULT '{}'::jsonb
               CHECK (pg_column_size(snapshot) <= 16384),
  has_image    BOOLEAN NOT NULL DEFAULT false,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.weekly_shares ENABLE ROW LEVEL SECURITY;

-- user_id immuable (checklist mass-assignment V1), même si le GRANT UPDATE l'exclut déjà.
DROP TRIGGER IF EXISTS weekly_shares_prevent_user_id_change ON public.weekly_shares;
CREATE TRIGGER weekly_shares_prevent_user_id_change
  BEFORE UPDATE ON public.weekly_shares
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();

REVOKE ALL ON public.weekly_shares FROM anon;
REVOKE ALL ON public.weekly_shares FROM authenticated;
GRANT SELECT, DELETE ON public.weekly_shares TO authenticated;
-- Le jeton n'est dans aucune liste : il ne s'écrit que par défaut ou par la RPC.
GRANT INSERT (user_id, enabled, indexable, display_name, week_start, snapshot, has_image, updated_at)
  ON public.weekly_shares TO authenticated;
GRANT UPDATE (enabled, indexable, display_name, week_start, snapshot, has_image, updated_at)
  ON public.weekly_shares TO authenticated;

DROP POLICY IF EXISTS "weekly_shares_select" ON public.weekly_shares;
CREATE POLICY "weekly_shares_select" ON public.weekly_shares
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "weekly_shares_insert" ON public.weekly_shares;
CREATE POLICY "weekly_shares_insert" ON public.weekly_shares
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "weekly_shares_update" ON public.weekly_shares;
CREATE POLICY "weekly_shares_update" ON public.weekly_shares
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "weekly_shares_delete" ON public.weekly_shares;
CREATE POLICY "weekly_shares_delete" ON public.weekly_shares
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- ─── Révocation : désactive et tire un nouveau jeton ────────────────
-- DEFINER parce que le GRANT par colonne exclut `token` ; périmètre tiré de
-- auth.uid() seul, aucun argument. L'image de l'ancien jeton est supprimée par
-- le client AVANT l'appel (API Storage, policy DELETE ci-dessous) : Storage
-- refuse les DELETE SQL directs sur storage.objects.
CREATE OR REPLACE FUNCTION public.revoke_weekly_share()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_old UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;
  SELECT token INTO v_old FROM public.weekly_shares WHERE user_id = v_uid;
  UPDATE public.weekly_shares
     SET enabled = false, indexable = false, has_image = false,
         token = gen_random_uuid(), updated_at = NOW()
   WHERE user_id = v_uid;
  RETURN v_old;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_weekly_share() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.revoke_weekly_share() FROM anon;
GRANT EXECUTE ON FUNCTION public.revoke_weekly_share() TO authenticated;

-- ─── Lecture publique par jeton ─────────────────────────────────────
-- Liste blanche stricte : nom d'affichage choisi par l'auteur (jamais l'email,
-- jamais l'id), semaine, instantané, indexable, présence d'image.
-- `indexable` n'est vrai que si l'instantané montre une activité (une page
-- vide n'est jamais proposée à l'indexation).
CREATE OR REPLACE FUNCTION public.get_public_weekly_share(p_token UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'display_name', s.display_name,
    'week_start',   s.week_start,
    'snapshot',     s.snapshot,
    'indexable',    s.indexable AND COALESCE((s.snapshot->>'activity')::int, 0) > 0,
    'has_image',    s.has_image
  )
  FROM public.weekly_shares s
  WHERE s.token = p_token AND s.enabled
$$;

REVOKE ALL ON FUNCTION public.get_public_weekly_share(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_weekly_share(UUID) TO anon, authenticated;

-- ─── Image : bucket public, écriture par le seul propriétaire du jeton ──
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('weekly-share', 'weekly-share', true, 524288, ARRAY['image/png'])
ON CONFLICT (id) DO UPDATE
  SET public = true, file_size_limit = 524288, allowed_mime_types = ARRAY['image/png'];

-- Pas de policy SELECT sur `weekly-share` : aucun listage. Une seule policy
-- PERMISSIVE par action sur storage.objects (mig. 049) : les policies
-- d'écriture des avatars (mig. 084) sont remplacées par une policy commune
-- dont le `OR` porte les deux buckets, chacun avec son prédicat inchangé.
DROP POLICY IF EXISTS "weekly_share_image_insert" ON storage.objects;
DROP POLICY IF EXISTS "weekly_share_image_update" ON storage.objects;
DROP POLICY IF EXISTS "weekly_share_image_delete" ON storage.objects;
DROP POLICY IF EXISTS "avatars_owner_insert" ON storage.objects;
DROP POLICY IF EXISTS "avatars_owner_update" ON storage.objects;
DROP POLICY IF EXISTS "avatars_owner_delete" ON storage.objects;

DROP POLICY IF EXISTS "storage_owner_insert" ON storage.objects;
CREATE POLICY "storage_owner_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      bucket_id = 'avatars'
      AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    )
    OR (
      bucket_id = 'weekly-share'
      AND name = (SELECT s.token::text || '.png' FROM public.weekly_shares s
                  WHERE s.user_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "storage_owner_update" ON storage.objects;
CREATE POLICY "storage_owner_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    (
      bucket_id = 'avatars'
      AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    )
    OR (
      bucket_id = 'weekly-share'
      AND name = (SELECT s.token::text || '.png' FROM public.weekly_shares s
                  WHERE s.user_id = (select auth.uid()))
    )
  )
  WITH CHECK (
    (
      bucket_id = 'avatars'
      AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    )
    OR (
      bucket_id = 'weekly-share'
      AND name = (SELECT s.token::text || '.png' FROM public.weekly_shares s
                  WHERE s.user_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "storage_owner_delete" ON storage.objects;
CREATE POLICY "storage_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    (
      bucket_id = 'avatars'
      AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    )
    OR (
      bucket_id = 'weekly-share'
      AND name = (SELECT s.token::text || '.png' FROM public.weekly_shares s
                  WHERE s.user_id = (select auth.uid()))
    )
  );
