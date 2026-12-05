-- Preuve de la mig. 269 (l'image du partage hebdo se relit par son propriétaire), acteur par acteur.
--
-- Forme de `208-210.proof.sql` : un SEUL bloc `DO` qui se termine TOUJOURS
-- par `RAISE EXCEPTION`. La migration est EMBARQUÉE (texte identique au
-- fichier, vérifié par `e2e/rls/preuves-dette-sql.test.ts`) : la preuve se
-- joue AVANT application et s'annule avec elle.
--   → « PREUVE-ANNULEE 0 ECHEC | info avant … | ok 01 … »
--
-- Acteurs : U et V, deux comptes (lignes `auth.users` et `weekly_shares`
-- fabriquées, annulées avec le bloc) · anon. Quatre objets : un avatar et
-- une image de partage par compte.
--
-- Ce qui est vérifié, APRÈS la migration :
--   · catalogue : une seule policy SELECT PERMISSIVE pour `authenticated` sur
--     `storage.objects`, `storage_owner_read` ; aucune pour anon sur les
--     deux buckets ;
--   · anon ne liste rien ;
--   · U relit son avatar (garantie de la 264, dont la preuve est dépassée)
--     et l'image de SON jeton (upsert et remove en ont besoin), rien de V,
--     et ne liste que son image dans `weekly-share` ;
--   · V symétrique ;
--   · après un changement de jeton (révocation), l'ancienne image ne se
--     relit plus : seule la suppression AVANT l'appel de révocation l'efface.
--
-- Procédure d'application en production (après accord d'Axel) :
--   1. relire le ledger : `268_` présente, jamais d'entrée `269_` ;
--   2. jouer CETTE preuve sur la préprod : « PREUVE-ANNULEE 0 ECHEC » ;
--   3. appliquer le fichier sous le nom `269_partage_hebdo_lecture_image` ;
--   4. relire `pg_policies` (schéma storage, table objects, SELECT) : une
--      ligne, `storage_owner_read`, `{authenticated}` ; puis changer sa
--      photo, publier un rapport avec image, le révoquer, et vérifier que
--      l'ancienne URL d'image répond 404.
--
-- Passe témoin, jouée SANS la migration (retirer l'`EXECUTE $mig$`) :
-- `ECHEC catalogue` (avatars_owner_read) et `ECHEC 03` (U ne relit pas
-- l'image de son jeton).

DO $proof$
DECLARE
  r     text[] := '{}';
  ko    int := 0;
  U     constant uuid := '00000000-0000-0000-0000-00000000a269';
  V     constant uuid := '00000000-0000-0000-0000-00000000b269';
  TU    constant uuid := '00000000-0000-0000-0000-0000000c0269';
  TV    constant uuid := '00000000-0000-0000-0000-0000000d0269';
  n     int;
  pols  text;
BEGIN
  -- ── Relevé AVANT ──────────────────────────────────────────────────
  SELECT string_agg(policyname || ':' || roles::text, ', ' ORDER BY policyname) INTO pols
    FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND cmd = 'SELECT';
  r := r || format('info avant : %s', coalesce(pols, 'aucune'));

  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 269 · l'image du partage hebdo s'écrit et s'efface vraiment
--
-- ── POURQUOI ───────────────────────────────────────────────────────
--
-- La mig. 268 ouvre l'écriture de `weekly-share/<jeton>.png` au propriétaire
-- du jeton (INSERT, UPDATE, DELETE) mais aucune policy SELECT. Or l'API
-- Storage relit l'objet sous la RLS de l'appelant :
--   · `upload(…, { upsert: true })` exige SELECT et UPDATE en plus d'INSERT
--     (doc Supabase, Storage Access Control) ;
--   · `remove()` exige SELECT et DELETE.
-- Sans SELECT, l'image du rapport n'était jamais écrite (erreur avalée par
-- le client) et la révocation ne pouvait pas effacer l'ancienne image, qui
-- serait restée publique à son URL (findings WS-1 et WS-2, revue du code).
--
-- ── CE QUI CHANGE ──────────────────────────────────────────────────
--
-- Une seule policy PERMISSIVE par action (mig. 049) : `avatars_owner_read`
-- (mig. 264) est remplacée par `storage_owner_read`, même forme que les
-- `storage_owner_*` de la 268, dont le `OR` porte les deux buckets :
--   · `avatars` : prédicat de la 264 inchangé (dossier de l'appelant) ;
--   · `weekly-share` : le seul objet `<jeton>.png` du jeton de l'appelant.
-- Pas de listage possible : chacun ne voit que son propre fichier, et rien
-- pour `anon`. L'affichage public passe par l'URL publique, hors RLS.
--
-- Retour arrière : supprimer `storage_owner_read`, puis rejouer la mig. 264.
--
-- ── ORDRE ──────────────────────────────────────────────────────────
--
-- Après la 268. Sans risque avant comme après le front. Après application,
-- publier un rapport avec image, le republier, le révoquer : l'ancienne URL
-- d'image doit répondre 404.
--
-- Rejouable. Preuve : `supabase/proofs/269.proof.sql`.
-- ═══════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "avatars_owner_read" ON storage.objects;

DROP POLICY IF EXISTS "storage_owner_read" ON storage.objects;
CREATE POLICY "storage_owner_read" ON storage.objects
  FOR SELECT TO authenticated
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
$mig$;

  -- ── Catalogue ─────────────────────────────────────────────────────
  SELECT count(*), string_agg(policyname || ':' || roles::text, ', ') INTO n, pols
    FROM pg_policies
   WHERE schemaname = 'storage' AND tablename = 'objects' AND cmd = 'SELECT'
     AND permissive = 'PERMISSIVE' AND 'authenticated' = ANY (roles)
     AND (coalesce(qual, '') LIKE '%avatars%' OR coalesce(qual, '') LIKE '%weekly-share%');
  IF n = 1 AND pols = 'storage_owner_read:{authenticated}' THEN
    r := r || 'ok catalogue : une seule policy SELECT des deux buckets pour authenticated, storage_owner_read'::text;
  ELSE
    ko := ko + 1; r := r || format('ECHEC catalogue : %s policy(s), %s', n, pols);
  END IF;
  SELECT count(*) INTO n FROM pg_policies
   WHERE schemaname = 'storage' AND tablename = 'objects' AND cmd = 'SELECT'
     AND ('anon' = ANY (roles) OR 'public' = ANY (roles))
     AND (coalesce(qual, '') LIKE '%avatars%' OR coalesce(qual, '') LIKE '%weekly-share%');
  IF n = 0 THEN r := r || 'ok catalogue anon : aucune policy SELECT sur les deux buckets'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC catalogue anon : %s policy(s)', n); END IF;

  -- ── Fixtures (rôle propriétaire) ──────────────────────────────────
  INSERT INTO auth.users (id, email) VALUES (U, 'u269@proof.invalid'), (V, 'v269@proof.invalid');
  INSERT INTO public.weekly_shares (user_id, token, enabled) VALUES (U, TU, true), (V, TV, true);
  INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true)
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO storage.buckets (id, name, public) VALUES ('weekly-share', 'weekly-share', true)
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO storage.objects (bucket_id, name) VALUES
    ('avatars', U::text || '/avatar.jpg'),
    ('avatars', V::text || '/avatar.jpg'),
    ('weekly-share', TU::text || '.png'),
    ('weekly-share', TV::text || '.png');

  -- ── anon ──────────────────────────────────────────────────────────
  EXECUTE 'SET LOCAL ROLE anon';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  BEGIN
    SELECT count(*) INTO n FROM storage.objects WHERE bucket_id IN ('avatars', 'weekly-share');
    IF n = 0 THEN r := r || 'ok 01 anon ne liste aucun des deux buckets'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 01 anon liste %s objet(s)', n); END IF;
  EXCEPTION WHEN insufficient_privilege THEN
    r := r || 'ok 01 anon ne liste aucun des deux buckets (42501)'::text;
  END;

  -- ── U ─────────────────────────────────────────────────────────────
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', U::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', U, 'role', 'authenticated')::text, true);
  BEGIN
    SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'avatars' AND name = U::text || '/avatar.jpg';
    IF n = 1 THEN r := r || 'ok 02 U lit son avatar (upsert, 264 inchangee)'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 02 U lit %s avatar(s) a lui', n); END IF;
    SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'weekly-share' AND name = TU::text || '.png';
    IF n = 1 THEN r := r || 'ok 03 U lit l image de son jeton (upsert, remove)'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 03 U lit %s image(s) de son jeton', n); END IF;
    SELECT count(*) INTO n FROM storage.objects
     WHERE (bucket_id = 'avatars' AND name = V::text || '/avatar.jpg')
        OR (bucket_id = 'weekly-share' AND name = TV::text || '.png');
    IF n = 0 THEN r := r || 'ok 04 U ne lit ni l avatar ni l image de V'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 04 U lit %s objet(s) de V', n); END IF;
    SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'weekly-share';
    IF n = 1 THEN r := r || 'ok 05 U ne liste que son image dans weekly-share'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 05 U liste %s image(s)', n); END IF;
  EXCEPTION WHEN OTHERS THEN
    ko := ko + 1; r := r || format('ECHEC 02-05 lecture refusee (%s %s)', SQLSTATE, SQLERRM);
  END;

  -- ── V ─────────────────────────────────────────────────────────────
  PERFORM set_config('request.jwt.claim.sub', V::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', V, 'role', 'authenticated')::text, true);
  BEGIN
    SELECT count(*) INTO n FROM storage.objects
     WHERE (bucket_id = 'avatars' AND name IN (U::text || '/avatar.jpg', V::text || '/avatar.jpg'))
        OR (bucket_id = 'weekly-share' AND name IN (TU::text || '.png', TV::text || '.png'));
    IF n = 2 THEN r := r || 'ok 06 V ne lit que son avatar et son image'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 06 V lit %s objet(s)', n); END IF;
  EXCEPTION WHEN OTHERS THEN
    ko := ko + 1; r := r || format('ECHEC 06 lecture refusee (%s %s)', SQLSTATE, SQLERRM);
  END;

  -- ── Ancien jeton : une image orpheline ne se relit plus ───────────
  EXECUTE 'RESET ROLE';
  UPDATE public.weekly_shares SET token = gen_random_uuid() WHERE user_id = U;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', U::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', U, 'role', 'authenticated')::text, true);
  BEGIN
    SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'weekly-share' AND name = TU::text || '.png';
    IF n = 0 THEN r := r || 'ok 07 apres changement de jeton, U ne relit plus l ancienne image'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 07 U relit %s ancienne(s) image(s)', n); END IF;
  EXCEPTION WHEN OTHERS THEN
    ko := ko + 1; r := r || format('ECHEC 07 lecture refusee (%s %s)', SQLSTATE, SQLERRM);
  END;

  RAISE EXCEPTION '%', format('PREUVE-ANNULEE %s ECHEC | %s', ko, array_to_string(r, ' | '));
END
$proof$;
