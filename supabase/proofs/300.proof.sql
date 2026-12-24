-- Preuve de la mig. 300 (départ d'un membre : droits et suppression de compte).
--
-- Un bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), à
-- jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, 01 à 03 échouent.
--
-- Acteurs : A propriétaire · M retiré de l'organisation · D efface son compte sans la quitter.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0300';
  M   constant uuid := '00000000-0000-0000-0000-0000000b0300';
  D   constant uuid := '00000000-0000-0000-0000-0000000c0300';
  O   constant uuid := '10000000-0000-0000-0000-000000000300';
  EQ  constant uuid := '20000000-0000-0000-0000-000000000300';
  n   int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 300 · Départ d'un membre : ses droits partent, son compte peut s'effacer
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175341), relue au catalogue.
--
-- Preuve : `supabase/proofs/300.proof.sql`.
--
--   · `write_org_audit` note une personne seulement si son compte existe encore.
--     La suppression d'un compte emporte ses droits et ses équipes, et chaque
--     ligne emportée citait au journal un compte déjà effacé : tout échouait.
--   · Les droits réglés au nom d'une personne partent avec son appartenance.
--     Ils restaient, et revenaient tels quels si elle rejoignait de nouveau.
--
-- Échoue si des droits visent une personne qui n'est plus membre : les retirer
-- d'abord. Idempotente.


SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.write_org_audit(
  p_org uuid, p_action text, p_target_type text, p_target_id uuid, p_target_user uuid, p_meta jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  INSERT INTO public.org_audit_log (org_id, actor_id, action, target_type, target_id, target_user_id, meta)
  SELECT p_org, (SELECT u.id FROM auth.users u WHERE u.id = auth.uid()), p_action, p_target_type, p_target_id,
         (SELECT u.id FROM auth.users u WHERE u.id = p_target_user), p_meta
   WHERE EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org);
$function$;

-- Même clé que `org_member_roles` et `org_absences`.
ALTER TABLE public.org_member_permissions
  DROP CONSTRAINT IF EXISTS org_member_permissions_member_fkey;
ALTER TABLE public.org_member_permissions
  ADD CONSTRAINT org_member_permissions_member_fkey
  FOREIGN KEY (org_id, user_id) REFERENCES public.organization_members (org_id, user_id) ON DELETE CASCADE;

$mig$;

  INSERT INTO auth.users (id, email) SELECT u, 'u' || right(u::text, 8) || '@p300.invalid' FROM unnest(ARRAY[A, M, D]) u;
  INSERT INTO public.organizations (id, name, owner_id, join_code) VALUES (O, 'Preuve 300', A, 'PRF300AA');
  INSERT INTO public.organization_members (org_id, user_id, role, manager_id)
    VALUES (O, A, 'admin', NULL), (O, M, 'member', A), (O, D, 'member', A) ON CONFLICT DO NOTHING;
  INSERT INTO public.org_teams (id, org_id, name) VALUES (EQ, O, 'EQ');
  INSERT INTO public.org_team_members (team_id, org_id, user_id) VALUES (EQ, O, M), (EQ, O, D);
  INSERT INTO public.org_member_permissions (org_id, user_id, can_create_okr) VALUES (O, M, false), (O, D, false)
    ON CONFLICT (org_id, user_id) DO UPDATE SET can_create_okr = false;
  -- Une même transaction revérifie les lignes d'audit qu'elle vient d'écrire :
  -- on repart d'un journal vide pour juger la seule suppression.
  DELETE FROM public.org_audit_log WHERE org_id = O;

  -- 01 · compte effacé sans quitter l'organisation
  BEGIN
    DELETE FROM auth.users WHERE id = D;
    res := res || 'ok 01 compte efface'::text;
  EXCEPTION WHEN OTHERS THEN ko := ko+1; res := res || ('ECHEC 01 ' || SQLERRM);
  END;

  -- 02 · le journal garde l'événement, sans la personne
  SELECT count(*) INTO n FROM public.org_audit_log WHERE org_id = O AND target_user_id IS NULL;
  IF n > 0 THEN res := res || 'ok 02 journal sans la personne'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 02'::text; END IF;

  -- 03 · retiré de l'organisation : ses droits partent
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM public.remove_member(O, M);
  EXECUTE 'RESET ROLE';
  SELECT count(*) INTO n FROM public.org_member_permissions WHERE org_id = O AND user_id = M;
  IF n = 0 THEN res := res || 'ok 03 droits retires au depart'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 03 ' || n); END IF;

  -- 04 · le retrait est journalisé avec son auteur et la personne
  IF EXISTS (SELECT 1 FROM public.org_audit_log WHERE org_id = O AND action = 'member.removed' AND actor_id = A AND target_user_id = M)
  THEN res := res || 'ok 04 retrait journalise'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 04'::text; END IF;

  -- 05 · le journal ne s'écrit pas à la main
  IF NOT has_function_privilege('authenticated', 'public.write_org_audit(uuid,text,text,uuid,uuid,jsonb)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.write_org_audit(uuid,text,text,uuid,uuid,jsonb)', 'EXECUTE')
  THEN res := res || 'ok 05 ecriture fermee'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 05'::text; END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
