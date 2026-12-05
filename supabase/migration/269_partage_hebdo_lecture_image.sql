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
